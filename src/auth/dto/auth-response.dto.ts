import { ApiProperty } from '@nestjs/swagger';

import { UserResponseDto } from '../../users/dto/user-response.dto';

export class AuthResponseDto {
  @ApiProperty({ description: 'JWT-токен доступу (короткоживучий)' })
  accessToken!: string;

  @ApiProperty({
    description: 'Refresh-токен. Також встановлюється як httpOnly-cookie `refresh_token`.',
  })
  refreshToken!: string;

  @ApiProperty({ description: 'Час життя accessToken у секундах', example: 900 })
  expiresIn!: number;

  @ApiProperty({ example: 'Bearer' })
  tokenType!: string;

  @ApiProperty({ type: UserResponseDto })
  user!: UserResponseDto;
}
