import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthProvider, User } from '@prisma/client';
import * as argon2 from 'argon2';

import { UsersRepository } from '../users/users.repository';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';

const buildUser = (overrides: Partial<User> = {}): User => ({
  id: 'user-1',
  email: 'anna@example.com',
  name: 'Анна',
  avatarUrl: null,
  passwordHash: null,
  passwordChangedAt: null,
  googleId: null,
  emailVerified: false,
  providers: [AuthProvider.LOCAL],
  points: 0,
  streakCount: 0,
  lastCompletedAt: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  ...overrides,
});

describe('AuthService', () => {
  let service: AuthService;
  let usersRepository: jest.Mocked<UsersRepository>;
  let tokenService: jest.Mocked<TokenService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersRepository,
          useValue: {
            findById: jest.fn(),
            findByEmail: jest.fn(),
            findByGoogleId: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            linkGoogleAccount: jest.fn(),
          },
        },
        {
          provide: TokenService,
          useValue: {
            issueTokenPair: jest.fn().mockResolvedValue({
              accessToken: 'access',
              refreshToken: 'refresh',
              expiresIn: 900,
            }),
            rotate: jest.fn(),
            revoke: jest.fn(),
            revokeAllForUser: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(AuthService);
    usersRepository = module.get(UsersRepository);
    tokenService = module.get(TokenService);
  });

  describe('register', () => {
    it('hashes the password with argon2id and never returns it', async () => {
      usersRepository.findByEmail.mockResolvedValue(null);
      usersRepository.create.mockImplementation((data) =>
        Promise.resolve(buildUser({ passwordHash: data.passwordHash as string })),
      );

      const result = await service.register({
        email: 'anna@example.com',
        name: 'Анна',
        password: 'Str0ngPass!',
      });

      const created = usersRepository.create.mock.calls[0][0];
      expect(created.passwordHash).toMatch(/^\$argon2id\$/);
      expect(await argon2.verify(created.passwordHash as string, 'Str0ngPass!')).toBe(true);
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(result.accessToken).toBe('access');
      expect(result.refreshToken).toBe('refresh');
    });

    it('rejects a duplicate email with 409', async () => {
      usersRepository.findByEmail.mockResolvedValue(buildUser());

      await expect(
        service.register({ email: 'anna@example.com', name: 'Анна', password: 'Str0ngPass!' }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(usersRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('issues tokens for valid credentials', async () => {
      const passwordHash = await argon2.hash('Str0ngPass!');
      usersRepository.findByEmail.mockResolvedValue(buildUser({ passwordHash }));

      const result = await service.login({ email: 'anna@example.com', password: 'Str0ngPass!' });

      expect(result.user.id).toBe('user-1');
      expect(tokenService.issueTokenPair).toHaveBeenCalled();
    });

    it('rejects a wrong password', async () => {
      const passwordHash = await argon2.hash('Str0ngPass!');
      usersRepository.findByEmail.mockResolvedValue(buildUser({ passwordHash }));

      await expect(
        service.login({ email: 'anna@example.com', password: 'WrongPass1' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects an unknown email without revealing that it is unknown', async () => {
      usersRepository.findByEmail.mockResolvedValue(null);

      await expect(
        service.login({ email: 'nobody@example.com', password: 'Str0ngPass!' }),
      ).rejects.toThrow('Невірний email або пароль');
    });

    it('rejects password login on a Google-only account', async () => {
      usersRepository.findByEmail.mockResolvedValue(
        buildUser({ passwordHash: null, providers: [AuthProvider.GOOGLE] }),
      );

      await expect(
        service.login({ email: 'anna@example.com', password: 'Str0ngPass!' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('loginWithGoogle', () => {
    const profile = {
      googleId: 'google-123',
      email: 'anna@example.com',
      emailVerified: true,
      name: 'Анна',
      avatarUrl: 'https://example.com/a.png',
    };

    it('signs in an already-linked account', async () => {
      usersRepository.findByGoogleId.mockResolvedValue(buildUser({ googleId: 'google-123' }));

      const result = await service.loginWithGoogle(profile);

      expect(result.user.id).toBe('user-1');
      expect(usersRepository.create).not.toHaveBeenCalled();
    });

    it('links the Google identity to an existing local account', async () => {
      usersRepository.findByGoogleId.mockResolvedValue(null);
      usersRepository.findByEmail.mockResolvedValue(buildUser());
      usersRepository.linkGoogleAccount.mockResolvedValue(
        buildUser({ googleId: 'google-123', providers: [AuthProvider.LOCAL, AuthProvider.GOOGLE] }),
      );

      const result = await service.loginWithGoogle(profile);

      expect(usersRepository.linkGoogleAccount).toHaveBeenCalledWith('user-1', {
        googleId: 'google-123',
        avatarUrl: 'https://example.com/a.png',
        providers: [AuthProvider.LOCAL, AuthProvider.GOOGLE],
      });
      expect(result.user.providers).toEqual([AuthProvider.LOCAL, AuthProvider.GOOGLE]);
    });

    it('refuses to link an unverified Google email to an existing account', async () => {
      usersRepository.findByGoogleId.mockResolvedValue(null);
      usersRepository.findByEmail.mockResolvedValue(buildUser());

      await expect(
        service.loginWithGoogle({ ...profile, emailVerified: false }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(usersRepository.linkGoogleAccount).not.toHaveBeenCalled();
    });

    it('provisions a new user when the email is unknown', async () => {
      usersRepository.findByGoogleId.mockResolvedValue(null);
      usersRepository.findByEmail.mockResolvedValue(null);
      usersRepository.create.mockResolvedValue(
        buildUser({ googleId: 'google-123', providers: [AuthProvider.GOOGLE] }),
      );

      await service.loginWithGoogle(profile);

      expect(usersRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ googleId: 'google-123', providers: [AuthProvider.GOOGLE] }),
      );
    });
  });
});
