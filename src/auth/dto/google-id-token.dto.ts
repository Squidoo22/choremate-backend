import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

/** Payload for the mobile/SPA flow: the client obtains the ID token from Google itself. */
export class GoogleIdTokenDto {
  @ApiProperty({ description: 'Google ID token (JWT), отриманий клієнтом від Google Sign-In' })
  @IsString()
  @MinLength(10)
  @MaxLength(4096)
  idToken!: string;
}
