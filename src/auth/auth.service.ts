import { ConflictException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { AuthProvider, User } from '@prisma/client';
import * as argon2 from 'argon2';

import { UserResponseDto } from '../users/dto/user-response.dto';
import { UsersRepository } from '../users/users.repository';
import type { AuthResponseDto } from './dto/auth-response.dto';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import type { GoogleProfilePayload, RequestContext } from './interfaces/jwt-payload.interface';
import { TokenService } from './token.service';

/**
 * OWASP-recommended argon2id parameters (19 MiB, 2 passes).
 * argon2id is preferred over bcrypt: memory-hard, no 72-byte input truncation.
 */
const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly tokenService: TokenService,
  ) {}

  async register(dto: RegisterDto, context: RequestContext = {}): Promise<AuthResponseDto> {
    const existing = await this.usersRepository.findByEmail(dto.email);

    if (existing) {
      throw new ConflictException('Користувач із таким email уже існує');
    }

    const passwordHash = await argon2.hash(dto.password, ARGON2_OPTIONS);

    const user = await this.usersRepository.create({
      email: dto.email,
      name: dto.name,
      passwordHash,
      providers: [AuthProvider.LOCAL],
    });

    this.logger.log(`Registered user ${user.id}`);

    return this.buildAuthResponse(user, context);
  }

  async login(dto: LoginDto, context: RequestContext = {}): Promise<AuthResponseDto> {
    const user = await this.usersRepository.findByEmail(dto.email);

    // Hash even when the user is missing so response time does not reveal
    // whether an email is registered.
    if (!user?.passwordHash) {
      await argon2.hash(dto.password, ARGON2_OPTIONS);
      throw new UnauthorizedException('Невірний email або пароль');
    }

    const valid = await argon2.verify(user.passwordHash, dto.password);

    if (!valid) {
      throw new UnauthorizedException('Невірний email або пароль');
    }

    return this.buildAuthResponse(user, context);
  }

  /**
   * Resolves a verified Google profile to a local account:
   * links it to an existing email, or provisions a new user.
   */
  async loginWithGoogle(
    profile: GoogleProfilePayload,
    context: RequestContext = {},
  ): Promise<AuthResponseDto> {
    const byGoogleId = await this.usersRepository.findByGoogleId(profile.googleId);

    if (byGoogleId) {
      return this.buildAuthResponse(byGoogleId, context);
    }

    const byEmail = await this.usersRepository.findByEmail(profile.email);

    if (byEmail) {
      // Only trust the email link when Google itself verified the address,
      // otherwise an unverified Google account could take over a local one.
      if (!profile.emailVerified) {
        throw new UnauthorizedException('Google-акаунт має непідтверджений email');
      }

      const providers = byEmail.providers.includes(AuthProvider.GOOGLE)
        ? byEmail.providers
        : [...byEmail.providers, AuthProvider.GOOGLE];

      const linked = await this.usersRepository.linkGoogleAccount(byEmail.id, {
        googleId: profile.googleId,
        avatarUrl: profile.avatarUrl ?? byEmail.avatarUrl,
        providers,
      });

      this.logger.log(`Linked Google identity to existing user ${linked.id}`);

      return this.buildAuthResponse(linked, context);
    }

    const created = await this.usersRepository.create({
      email: profile.email,
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      googleId: profile.googleId,
      emailVerified: profile.emailVerified,
      providers: [AuthProvider.GOOGLE],
    });

    this.logger.log(`Provisioned user ${created.id} from Google sign-in`);

    return this.buildAuthResponse(created, context);
  }

  async refresh(rawRefreshToken: string, context: RequestContext = {}): Promise<AuthResponseDto> {
    const { user, ...tokens } = await this.tokenService.rotate(rawRefreshToken, context);

    return {
      ...tokens,
      tokenType: 'Bearer',
      user: UserResponseDto.fromEntity(user),
    };
  }

  async logout(rawRefreshToken: string): Promise<void> {
    await this.tokenService.revoke(rawRefreshToken);
  }

  async logoutAll(userId: string): Promise<void> {
    await this.tokenService.revokeAllForUser(userId);
  }

  private async buildAuthResponse(user: User, context: RequestContext): Promise<AuthResponseDto> {
    const tokens = await this.tokenService.issueTokenPair(user, context);

    return {
      ...tokens,
      tokenType: 'Bearer',
      user: UserResponseDto.fromEntity(user),
    };
  }
}
