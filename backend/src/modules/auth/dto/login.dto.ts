import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength, ValidateBy } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    typeof obj.email === 'string' ? obj.email.trim().toLowerCase() : obj.email,
  )
  @IsString()
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiProperty({ format: 'password' })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.password)
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  @ValidateBy({
    name: 'maxPasswordBytes',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= 72,
      defaultMessage: () => 'password must not exceed 72 UTF-8 bytes',
    },
  })
  password!: string;
}
