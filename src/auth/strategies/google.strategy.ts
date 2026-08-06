import { Inject, Injectable } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Profile, Strategy, VerifyCallback } from 'passport-google-oauth20';

import { googleConfig } from '../../config/google.config';
import type { GoogleProfilePayload } from '../interfaces/jwt-payload.interface';

/**
 * Browser redirect flow. Registered only when Google credentials are configured
 * (see AuthModule providers), so a missing client id cannot break startup.
 */
@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(
    @Inject(googleConfig.KEY)
    config: ConfigType<typeof googleConfig>,
  ) {
    super({
      clientID: config.clientId,
      clientSecret: config.clientSecret,
      callbackURL: config.callbackUrl,
      scope: ['email', 'profile'],
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
    done: VerifyCallback,
  ): void {
    const email = profile.emails?.[0];

    if (!email?.value) {
      done(new Error('Google-профіль не містить email'), false);
      return;
    }

    // passport normalises `verified` inconsistently (boolean or "true"), so the raw
    // userinfo claim is the reliable source.
    const rawVerified = (profile._json as { email_verified?: boolean }).email_verified;
    const normalisedVerified =
      rawVerified === true || (email as { verified?: boolean | string }).verified === true;

    const payload: GoogleProfilePayload = {
      googleId: profile.id,
      email: email.value.toLowerCase(),
      emailVerified: normalisedVerified,
      name: profile.displayName || email.value.split('@')[0],
      avatarUrl: profile.photos?.[0]?.value,
    };

    done(null, payload);
  }
}
