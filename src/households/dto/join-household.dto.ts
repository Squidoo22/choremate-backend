import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

export class JoinHouseholdDto {
  @ApiProperty({ example: 'K7M2QPXR', description: 'Код запрошення (8 символів)' })
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/, {
    message: 'Некоректний формат коду запрошення',
  })
  inviteCode!: string;
}
