import { registerAs } from '@nestjs/config';

export const jwtConfig = registerAs('jwt', () => ({
  secret: process.env.JWT_SECRET as string,
  accessTokenTtl: process.env.JWT_ACCESS_TTL ?? '15m',
  // Refresh tokens are opaque random strings, so this is a plain duration in days.
  refreshTokenTtlDays: parseInt(process.env.JWT_REFRESH_TTL_DAYS ?? '30', 10),
  issuer: process.env.JWT_ISSUER ?? 'choremate-api',
  audience: process.env.JWT_AUDIENCE ?? 'choremate-app',
}));
