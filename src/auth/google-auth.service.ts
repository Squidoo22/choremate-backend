import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

import { googleConfig } from '../config/google.config';
import type { GoogleProfilePayload } from './interfaces/jwt-payload.interface';

/**
 * Verifies Google ID tokens sent directly by mobile/SPA clients.
 * The browser redirect flow is handled by GoogleStrategy instead.
 */
@Injectable()
export class GoogleAuthService {
  private readonly logger = new Logger(GoogleAuthService.name);
  private readonly client?: OAuth2Client;

  constructor(
    @Inject(googleConfig.KEY)
    private readonly config: ConfigType<typeof googleConfig>,
  ) {
    if (config.enabled) {
      this.client = new OAuth2Client(config.clientId);
    } else {
      this.logger.warn('GOOGLE_CLIENT_ID/SECRET not set — Google sign-in is disabled');
    }
  }

  isEnabled(): boolean {
    return this.config.enabled;
  }

  async verifyIdToken(idToken: string): Promise<GoogleProfilePayload> {
    if (!this.client) {
      throw new ServiceUnavailableException('Вхід через Google не налаштовано на сервері');
    }

    let payload;

    try {
      // Checks signature, expiry, issuer and that `aud` is our own client id.
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: this.config.clientId,
      });
      payload = ticket.getPayload();
    } catch (error) {
      this.logger.warn(`Google ID token verification failed: ${(error as Error).message}`);
      throw new UnauthorizedException('Недійсний Google ID token');
    }

    if (!payload?.sub || !payload.email) {
      throw new UnauthorizedException('Google ID token не містить email');
    }

    return {
      googleId: payload.sub,
      email: payload.email.toLowerCase(),
      emailVerified: payload.email_verified === true,
      name: payload.name ?? payload.email.split('@')[0],
      avatarUrl: payload.picture,
    };
  }
}
