import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma, Role } from '@prisma/client';

import { appConfig } from '../config/app.config';
import { HouseholdsRepository, HouseholdWithMembers } from './households.repository';
import { HouseholdsService } from './households.service';
import { InviteCodeService } from './invite-code.service';

const buildHousehold = (overrides: Partial<HouseholdWithMembers> = {}): HouseholdWithMembers =>
  ({
    id: 'house-1',
    name: 'Наша квартира',
    inviteCode: 'K7M2QPXR',
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    members: [
      {
        id: 'member-1',
        role: Role.ADMIN,
        joinedAt: new Date('2026-01-01'),
        userId: 'user-1',
        householdId: 'house-1',
        user: {
          id: 'user-1',
          email: 'anna@example.com',
          name: 'Анна',
          avatarUrl: null,
          points: 0,
        },
      },
    ],
    ...overrides,
  }) as HouseholdWithMembers;

describe('HouseholdsService', () => {
  let service: HouseholdsService;
  let repository: jest.Mocked<HouseholdsRepository>;
  let inviteCodes: jest.Mocked<InviteCodeService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HouseholdsService,
        {
          provide: HouseholdsRepository,
          useValue: {
            createWithAdmin: jest.fn(),
            findById: jest.fn(),
            findByInviteCode: jest.fn(),
            findMembership: jest.fn(),
            addMember: jest.fn(),
            listForUser: jest.fn(),
          },
        },
        {
          provide: InviteCodeService,
          useValue: { generateUnique: jest.fn().mockResolvedValue('K7M2QPXR') },
        },
        {
          provide: appConfig.KEY,
          useValue: { clientUrl: 'http://localhost:5173/' },
        },
      ],
    }).compile();

    service = module.get(HouseholdsService);
    repository = module.get(HouseholdsRepository);
    inviteCodes = module.get(InviteCodeService);
  });

  describe('create', () => {
    it('creates the space with the creator as ADMIN', async () => {
      repository.createWithAdmin.mockResolvedValue(buildHousehold());

      const result = await service.create({ name: 'Наша квартира' }, 'user-1');

      expect(inviteCodes.generateUnique).toHaveBeenCalled();
      expect(repository.createWithAdmin).toHaveBeenCalledWith({
        name: 'Наша квартира',
        inviteCode: 'K7M2QPXR',
        creatorId: 'user-1',
      });
      expect(result.members[0]).toMatchObject({ userId: 'user-1', role: Role.ADMIN });
    });

    it('returns the invite code and a ready-to-share link', async () => {
      repository.createWithAdmin.mockResolvedValue(buildHousehold());

      const result = await service.create({ name: 'Наша квартира' }, 'user-1');

      expect(result.inviteCode).toBe('K7M2QPXR');
      // Trailing slash in CLIENT_URL must not produce a double slash.
      expect(result.inviteLink).toBe('http://localhost:5173/join/K7M2QPXR');
    });
  });

  describe('join', () => {
    it('adds the user as a MEMBER', async () => {
      repository.findByInviteCode.mockResolvedValue(buildHousehold());
      repository.findMembership.mockResolvedValue(null);
      repository.findById.mockResolvedValue(
        buildHousehold({
          members: [
            ...buildHousehold().members,
            {
              id: 'member-2',
              role: Role.MEMBER,
              joinedAt: new Date(),
              userId: 'user-2',
              householdId: 'house-1',
              user: {
                id: 'user-2',
                email: 'bohdan@example.com',
                name: 'Богдан',
                avatarUrl: null,
                points: 0,
              },
            } as HouseholdWithMembers['members'][number],
          ],
        }),
      );

      const result = await service.join({ inviteCode: 'K7M2QPXR' }, 'user-2');

      expect(repository.addMember).toHaveBeenCalledWith('user-2', 'house-1');
      expect(result.members).toHaveLength(2);
    });

    it('404s on an unknown invite code', async () => {
      repository.findByInviteCode.mockResolvedValue(null);

      await expect(service.join({ inviteCode: 'AAAAAAAA' }, 'user-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('409s when already a member', async () => {
      repository.findByInviteCode.mockResolvedValue(buildHousehold());
      repository.findMembership.mockResolvedValue({ id: 'member-1' } as never);

      await expect(service.join({ inviteCode: 'K7M2QPXR' }, 'user-1')).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(repository.addMember).not.toHaveBeenCalled();
    });

    it('409s when a concurrent join wins the race to the unique index', async () => {
      repository.findByInviteCode.mockResolvedValue(buildHousehold());
      repository.findMembership.mockResolvedValue(null);
      repository.addMember.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '6.0.0',
        }),
      );

      await expect(service.join({ inviteCode: 'K7M2QPXR' }, 'user-2')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('does not swallow unrelated database errors', async () => {
      repository.findByInviteCode.mockResolvedValue(buildHousehold());
      repository.findMembership.mockResolvedValue(null);
      repository.addMember.mockRejectedValue(new Error('connection lost'));

      await expect(service.join({ inviteCode: 'K7M2QPXR' }, 'user-2')).rejects.toThrow(
        'connection lost',
      );
    });
  });

  describe('findOne', () => {
    it('forbids access to a non-member', async () => {
      repository.findById.mockResolvedValue(buildHousehold());

      await expect(service.findOne('house-1', 'stranger')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('returns the space to a member', async () => {
      repository.findById.mockResolvedValue(buildHousehold());

      const result = await service.findOne('house-1', 'user-1');

      expect(result.id).toBe('house-1');
    });
  });
});
