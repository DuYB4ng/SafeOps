import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength, MinLength, ValidateBy } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LoginDto } from './login.dto';

export class RegisterDto extends LoginDto {
  @ApiProperty({ minLength: 8, description: 'Maximum 72 UTF-8 bytes (bcrypt)' })
  @MinLength(8)
  @ValidateBy({
    name: 'maxPasswordBytes',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= 72,
      defaultMessage: () => 'password must not exceed 72 UTF-8 bytes',
    },
  })
  declare password: string;

  @ApiProperty({ maxLength: 255 })
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    typeof obj.fullName === 'string' ? obj.fullName.trim() : obj.fullName,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fullName!: string;

  @ApiPropertyOptional({ maxLength: 20 })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.phone)
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9 ()-]{3,20}$/)
  @MaxLength(20)
  phone?: string;
}
