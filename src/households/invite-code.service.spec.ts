import { InternalServerErrorException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { PrismaService } from '../prisma/prisma.service';
import { InviteCodeService } from './invite-code.service';

describe('InviteCodeService', () => {
  let service: InviteCodeService;
  let findUnique: jest.Mock;

  beforeEach(async () => {
    findUnique = jest.fn().mockResolvedValue(null);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InviteCodeService,
        { provide: PrismaService, useValue: { household: { findUnique } } },
      ],
    }).compile();

    service = module.get(InviteCodeService);
  });

  it('generates an 8-character code from the unambiguous alphabet', async () => {
    const code = await service.generateUnique();

    expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
    expect(code).not.toMatch(/[01OIL]/);
  });

  it('produces distinct codes across calls', async () => {
    const codes = await Promise.all(Array.from({ length: 50 }, () => service.generateUnique()));

    expect(new Set(codes).size).toBe(50);
  });

  it('retries when the generated code is already taken', async () => {
    findUnique.mockResolvedValueOnce({ id: 'existing' }).mockResolvedValue(null);

    const code = await service.generateUnique();

    expect(findUnique).toHaveBeenCalledTimes(2);
    expect(code).toHaveLength(8);
  });

  it('gives up after repeated collisions instead of looping forever', async () => {
    findUnique.mockResolvedValue({ id: 'existing' });

    await expect(service.generateUnique()).rejects.toBeInstanceOf(InternalServerErrorException);
  });
});
