import { PickType, ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Matches, MinLength, ValidateBy } from 'class-validator';
import { LoginDto } from './login.dto';

export class NewPasswordDto {
  @ApiProperty({ minLength: 8, description: 'Maximum 72 UTF-8 bytes; never trimmed.' })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.newPassword)
  @IsString()
  @MinLength(8)
  @ValidateBy({
    name: 'maxPasswordBytes',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= 72,
      defaultMessage: () => 'newPassword must not exceed 72 UTF-8 bytes',
    },
  })
  newPassword!: string;
}

export class ChangePasswordDto extends NewPasswordDto {
  @ApiProperty({ format: 'password' })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.currentPassword)
  @IsString()
  @MinLength(1)
  @ValidateBy({
    name: 'maxCurrentPasswordBytes',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= 72,
    },
  })
  currentPassword!: string;
}

// Reuse the approved password validators without inheriting unrelated registration fields.
export class ResetPasswordDto extends NewPasswordDto {
  @ApiProperty({ minLength: 64, maxLength: 64 })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.token)
  @IsString()
  @Matches(/^[a-f0-9]{64}$/)
  token!: string;
}

export class ForgotPasswordDto extends PickType(LoginDto, ['email'] as const) {}
