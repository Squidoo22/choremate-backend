import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { User } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';

import { jwtConfig } from '../config/jwt.config';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestContext } from './interfaces/jwt-payload.interface';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface RotatedTokenPair extends TokenPair {
  user: User;
}

@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    @Inject(jwtConfig.KEY)
    private readonly config: ConfigType<typeof jwtConfig>,
  ) {}

  async issueTokenPair(user: User, context: RequestContext = {}): Promise<TokenPair> {
    const accessToken = await this.signAccessToken(user);
    const refreshToken = await this.createRefreshToken(user.id, context);

    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessTokenTtlSeconds(),
    };
  }

  /**
   * Exchanges a refresh token for a fresh pair. The presented token is revoked in
   * the same transaction, so each refresh token is usable exactly once.
   * Replaying an already-rotated token revokes the whole family.
   */
  async rotate(rawToken: string, context: RequestContext = {}): Promise<RotatedTokenPair> {
    const tokenHash = this.hash(rawToken);

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored) {
      throw new UnauthorizedException('Недійсний refresh-токен');
    }

    if (stored.revokedAt) {
      // A revoked token being replayed means it leaked — drop every session.
      this.logger.warn(`Refresh token reuse detected for user ${stored.userId}`);
      await this.revokeAllForUser(stored.userId);
      throw new UnauthorizedException('Refresh-токен уже було використано');
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Термін дії refresh-токена минув');
    }

    const rawNext = this.generateRawToken();
    const nextId = await this.prisma.$transaction(async (tx) => {
      const next = await tx.refreshToken.create({
        data: {
          tokenHash: this.hash(rawNext),
          userId: stored.userId,
          expiresAt: this.refreshExpiryDate(),
          userAgent: context.userAgent ?? null,
          ip: context.ip ?? null,
        },
      });

      await tx.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date(), replacedById: next.id },
      });

      return next.id;
    });

    this.logger.debug(`Rotated refresh token ${stored.id} -> ${nextId}`);

    return {
      accessToken: await this.signAccessToken(stored.user),
      refreshToken: rawNext,
      expiresIn: this.accessTokenTtlSeconds(),
      user: stored.user,
    };
  }

  /** Idempotent: logging out with an unknown or already-revoked token is not an error. */
  async revoke(rawToken: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.hash(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  refreshCookieMaxAgeMs(): number {
    return this.config.refreshTokenTtlDays * 24 * 60 * 60 * 1000;
  }

  private async createRefreshToken(userId: string, context: RequestContext): Promise<string> {
    const raw = this.generateRawToken();

    await this.prisma.refreshToken.create({
      data: {
        tokenHash: this.hash(raw),
        userId,
        expiresAt: this.refreshExpiryDate(),
        userAgent: context.userAgent ?? null,
        ip: context.ip ?? null,
      },
    });

    return raw;
  }

  private signAccessToken(user: User): Promise<string> {
    // Deliberately minimal: no roles or profile data that could go stale or leak.
    return this.jwtService.signAsync({ sub: user.id, email: user.email });
  }

  private generateRawToken(): string {
    return randomBytes(48).toString('base64url');
  }

  /**
   * Refresh tokens are 384 bits of entropy, so a fast digest is enough — and unlike
   * a slow KDF it allows an indexed lookup instead of scanning every row.
   */
  private hash(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private refreshExpiryDate(): Date {
    return new Date(Date.now() + this.refreshCookieMaxAgeMs());
  }

  private accessTokenTtlSeconds(): number {
    const ttl = this.config.accessTokenTtl;
    const match = /^(\d+)([smhd])?$/.exec(ttl.trim());

    if (!match) {
      return 900;
    }

    const value = parseInt(match[1], 10);
    const unit = match[2] ?? 's';
    const multipliers: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };

    return value * (multipliers[unit] ?? 1);
  }
}
