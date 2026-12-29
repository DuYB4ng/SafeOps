import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 255 })
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    typeof obj.fullName === 'string' ? obj.fullName.trim() : obj.fullName,
  )
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional({ nullable: true, pattern: '^[0-9]{10}$' })
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    typeof obj.phone === 'string' ? obj.phone.trim() : obj.phone,
  )
  @IsOptional()
  @IsString()
  @Matches(/^[0-9]{10}$/)
  phone?: string | null;
}
