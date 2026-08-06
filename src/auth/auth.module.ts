import { Module, Provider } from '@nestjs/common';
import { ConfigModule, ConfigType } from '@nestjs/config';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

import { googleConfig } from '../config/google.config';
import { jwtConfig } from '../config/jwt.config';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { GoogleOAuthGuard } from './guards/google-oauth.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { GoogleStrategy } from './strategies/google.strategy';
import { JwtStrategy } from './strategies/jwt.strategy';
import { TokenService } from './token.service';

/**
 * passport-google-oauth20 throws at construction time without a client id, so the
 * strategy is only registered when Google credentials are actually configured.
 */
const googleStrategyProvider: Provider = {
  provide: GoogleStrategy,
  inject: [googleConfig.KEY],
  useFactory: (config: ConfigType<typeof googleConfig>) =>
    config.enabled ? new GoogleStrategy(config) : null,
};

@Module({
  imports: [
    UsersModule,
    PassportModule.register({ defaultStrategy: 'jwt', session: false }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [jwtConfig.KEY],
      useFactory: (config: ConfigType<typeof jwtConfig>) => ({
        secret: config.secret,
        signOptions: {
          // @nestjs/jwt types this as a `ms` template literal; ours comes from env.
          expiresIn: config.accessTokenTtl as JwtSignOptions['expiresIn'],
          issuer: config.issuer,
          audience: config.audience,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenService,
    GoogleAuthService,
    JwtStrategy,
    JwtAuthGuard,
    GoogleOAuthGuard,
    googleStrategyProvider,
  ],
  exports: [AuthService, TokenService, JwtAuthGuard],
})
export class AuthModule {}
