import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'anna@example.com' })
  @IsEmail({}, { message: 'Некоректний формат email' })
  @MaxLength(255)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase().trim() : value,
  )
  email!: string;

  @ApiProperty({ example: 'Анна Коваленко', minLength: 2, maxLength: 100 })
  @IsString()
  @MinLength(2, { message: "Ім'я має містити щонайменше 2 символи" })
  @MaxLength(100)
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  name!: string;

  @ApiProperty({
    example: 'Str0ngPass!',
    minLength: 8,
    maxLength: 128,
    description: 'Мінімум 8 символів, велика й мала літери та цифра',
  })
  @IsString()
  @MinLength(8, { message: 'Пароль має містити щонайменше 8 символів' })
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message: 'Пароль має містити велику літеру, малу літеру та цифру',
  })
  password!: string;
}
