import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';

import { jwtConfig } from '../config/jwt.config';
import { PrismaService } from '../prisma/prisma.service';
import { TokenService } from './token.service';

describe('TokenService', () => {
  let service: TokenService;
  let prisma: {
    refreshToken: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const user = { id: 'user-1', email: 'anna@example.com' };

  beforeEach(async () => {
    prisma = {
      refreshToken: {
        create: jest.fn().mockResolvedValue({ id: 'token-2' }),
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TokenService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: { signAsync: jest.fn().mockResolvedValue('access') } },
        {
          provide: jwtConfig.KEY,
          useValue: {
            secret: 'x'.repeat(32),
            accessTokenTtl: '15m',
            refreshTokenTtlDays: 30,
            issuer: 'choremate-api',
            audience: 'choremate-app',
          },
        },
      ],
    }).compile();

    service = module.get(TokenService);
  });

  it('persists only the hash of the refresh token, never the raw value', async () => {
    const pair = await service.issueTokenPair(user as never);

    const stored = prisma.refreshToken.create.mock.calls[0][0].data as { tokenHash: string };
    expect(stored.tokenHash).toHaveLength(64);
    expect(stored.tokenHash).not.toBe(pair.refreshToken);
    expect(pair.expiresIn).toBe(900);
  });

  it('rotates a valid token and revokes the presented one', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'token-1',
      userId: 'user-1',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user,
    });

    const result = await service.rotate('raw-token');

    expect(result.refreshToken).not.toBe('raw-token');
    expect(prisma.refreshToken.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'token-1' },
        data: expect.objectContaining({ replacedById: 'token-2' }),
      }),
    );
  });

  it('revokes every session when an already-used token is replayed', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'token-1',
      userId: 'user-1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
      user,
    });

    await expect(service.rotate('raw-token')).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null },
      data: expect.objectContaining({ revokedAt: expect.any(Date) as Date }),
    });
  });

  it('rejects an expired token', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'token-1',
      userId: 'user-1',
      revokedAt: null,
      expiresAt: new Date(Date.now() - 1),
      user,
    });

    await expect(service.rotate('raw-token')).rejects.toThrow('Термін дії refresh-токена минув');
  });

  it('rejects an unknown token', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue(null);

    await expect(service.rotate('raw-token')).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
