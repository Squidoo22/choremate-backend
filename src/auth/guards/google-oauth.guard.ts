import { ExecutionContext, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

import { GoogleAuthService } from '../google-auth.service';

/** Fails with a clear 503 when Google credentials are absent, instead of a passport crash. */
@Injectable()
export class GoogleOAuthGuard extends AuthGuard('google') {
  constructor(private readonly googleAuthService: GoogleAuthService) {
    super({ accessType: 'offline', prompt: 'select_account' });
  }

  canActivate(context: ExecutionContext) {
    if (!this.googleAuthService.isEnabled()) {
      throw new ServiceUnavailableException('Вхід через Google не налаштовано на сервері');
    }

    return super.canActivate(context);
  }
}
