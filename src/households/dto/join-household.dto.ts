import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Transform } from 'class-transformer';
import { IsOptional, IsString, Matches } from 'class-validator';

export const INVITE_CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;

/**
 * Users paste codes straight out of chats: "k7m2-qpxr", " K7M2 QPXR ".
 * Separators and case are cosmetic, so they are normalized away — but unknown
 * characters are kept so the pattern below rejects them instead of silently
 * turning a typo into a different valid code.
 */
export function normalizeInviteCode(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  return value.replace(/[\s\-_]/g, '').toUpperCase();
}

export class JoinHouseholdDto {
  @ApiProperty({
    example: 'K7M2QPXR',
    description: 'Код запрошення (8 символів). Приймається також як `invite_code`.',
  })
  // @Expose is required: without it class-transformer skips this property
  // entirely when the payload only carries the snake_case alias.
  @Expose()
  @Transform(({ value, obj }: { value: unknown; obj: { invite_code?: unknown } }) =>
    normalizeInviteCode(value ?? obj.invite_code),
  )
  @IsString()
  @Matches(INVITE_CODE_PATTERN, { message: 'Некоректний формат коду запрошення' })
  inviteCode!: string;

  /**
   * snake_case alias from the API contract. Declared so the global
   * `forbidNonWhitelisted` pipe accepts it; the value is read via inviteCode.
   */
  @ApiPropertyOptional({ example: 'K7M2QPXR', description: 'Аліас для `inviteCode`' })
  @IsOptional()
  @IsString()
  invite_code?: string;
}
