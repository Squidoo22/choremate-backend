import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AuthProvider, User } from '@prisma/client';
import { Expose } from 'class-transformer';

/**
 * Explicit response shape — the User entity carries passwordHash and is never
 * serialized directly.
 */
export class UserResponseDto {
  @ApiProperty({ format: 'uuid' })
  @Expose()
  id!: string;

  @ApiProperty({ example: 'anna@example.com' })
  @Expose()
  email!: string;

  @ApiProperty({ example: 'Анна' })
  @Expose()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  @Expose()
  avatarUrl!: string | null;

  @ApiProperty({ enum: AuthProvider, isArray: true })
  @Expose()
  providers!: AuthProvider[];

  @ApiProperty()
  @Expose()
  emailVerified!: boolean;

  @ApiProperty()
  @Expose()
  createdAt!: Date;

  static fromEntity(user: User): UserResponseDto {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      providers: user.providers,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
    };
  }
}
