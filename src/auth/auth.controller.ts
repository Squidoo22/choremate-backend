import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';

import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type';
import { appConfig } from '../config/app.config';
import { googleConfig } from '../config/google.config';
import { UserResponseDto } from '../users/dto/user-response.dto';
import { AuthService } from './auth.service';
import { AuthResponseDto } from './dto/auth-response.dto';
import { GoogleIdTokenDto } from './dto/google-id-token.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { GoogleAuthService } from './google-auth.service';
import { GoogleOAuthGuard } from './guards/google-oauth.guard';
import type { GoogleProfilePayload, RequestContext } from './interfaces/jwt-payload.interface';
import { TokenService } from './token.service';

const REFRESH_COOKIE = 'refresh_token';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly googleAuthService: GoogleAuthService,
    private readonly tokenService: TokenService,
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
    @Inject(googleConfig.KEY) private readonly google: ConfigType<typeof googleConfig>,
  ) {}

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Реєстрація користувача (email + пароль)' })
  @ApiCreatedResponse({ type: AuthResponseDto })
  async register(
    @Body() dto: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const result = await this.authService.register(dto, this.contextOf(request));
    this.setRefreshCookie(response, result.refreshToken);
    return result;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Вхід за email і паролем' })
  @ApiOkResponse({ type: AuthResponseDto })
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const result = await this.authService.login(dto, this.contextOf(request));
    this.setRefreshCookie(response, result.refreshToken);
    return result;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Оновлення пари токенів (з ротацією refresh-токена)' })
  @ApiOkResponse({ type: AuthResponseDto })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const token = dto.refreshToken ?? this.refreshCookieOf(request);

    if (!token) {
      throw new UnauthorizedException('Refresh-токен відсутній');
    }

    const result = await this.authService.refresh(token, this.contextOf(request));
    this.setRefreshCookie(response, result.refreshToken);
    return result;
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Вихід: анулює переданий refresh-токен' })
  async logout(
    @Body() dto: RefreshTokenDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = dto.refreshToken ?? this.refreshCookieOf(request);

    if (token) {
      await this.authService.logout(token);
    }

    response.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @ApiBearerAuth()
  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Вихід на всіх пристроях' })
  async logoutAll(
    @CurrentUser('id') userId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.authService.logoutAll(userId);
    response.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Поточний користувач' })
  @ApiOkResponse({ type: UserResponseDto })
  me(@CurrentUser() user: AuthenticatedUser): AuthenticatedUser {
    return user;
  }

  // --- Google: flow 1, ID token verified server-side (мобільний/SPA клієнт) ---

  @Public()
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Вхід через Google за ID-токеном, отриманим клієнтом' })
  @ApiOkResponse({ type: AuthResponseDto })
  async googleIdToken(
    @Body() dto: GoogleIdTokenDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const profile = await this.googleAuthService.verifyIdToken(dto.idToken);
    const result = await this.authService.loginWithGoogle(profile, this.contextOf(request));
    this.setRefreshCookie(response, result.refreshToken);
    return result;
  }

  // --- Google: flow 2, серверний redirect (веб) ---

  @Public()
  @Get('google')
  @UseGuards(GoogleOAuthGuard)
  @ApiOperation({ summary: 'Старт OAuth-редіректу на Google' })
  googleRedirect(): void {
    // The guard performs the redirect; this body is never reached.
  }

  @Public()
  @Get('google/callback')
  @UseGuards(GoogleOAuthGuard)
  @ApiOperation({ summary: 'Callback Google OAuth — редіректить на клієнт із токенами' })
  async googleCallback(
    @Req() request: Request & { user: GoogleProfilePayload },
    @Res() response: Response,
  ): Promise<void> {
    try {
      const result = await this.authService.loginWithGoogle(request.user, this.contextOf(request));

      this.setRefreshCookie(response, result.refreshToken);

      // Only the short-lived access token travels in the URL; the refresh token
      // stays in the httpOnly cookie so it never reaches browser history or logs.
      const redirect = new URL(this.google.successRedirectUrl);
      redirect.searchParams.set('access_token', result.accessToken);
      redirect.searchParams.set('expires_in', String(result.expiresIn));

      response.redirect(redirect.toString());
    } catch {
      response.redirect(this.google.failureRedirectUrl);
    }
  }

  private contextOf(request: Request): RequestContext {
    return {
      userAgent: request.headers['user-agent'],
      ip: request.ip,
    };
  }

  private refreshCookieOf(request: Request): string | undefined {
    return (request.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];
  }

  private setRefreshCookie(response: Response, token: string): void {
    response.cookie(REFRESH_COOKIE, token, {
      ...this.cookieOptions(),
      maxAge: this.tokenService.refreshCookieMaxAgeMs(),
    });
  }

  private cookieOptions() {
    const isProduction = this.app.environment === 'production';

    return {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? ('none' as const) : ('lax' as const),
      path: '/',
    };
  }
}
