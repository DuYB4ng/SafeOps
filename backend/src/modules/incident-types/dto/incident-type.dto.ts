import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  NotContains,
  ValidateIf,
} from 'class-validator';
import { UnitType } from '../../../common/enums';

export class CreateIncidentTypeDto {
  @ApiProperty({ minLength: 1, maxLength: 50, pattern: '^[A-Z0-9_]{1,50}$' })
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    typeof obj.code === 'string' ? obj.code.trim() : obj.code,
  )
  @IsString()
  @Matches(/^[A-Z0-9_]{1,50}$/)
  code!: string;

  @ApiProperty({ minLength: 1, maxLength: 100 })
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    typeof obj.name === 'string' ? obj.name.trim() : obj.name,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @NotContains('\u0000', { message: 'name must not contain NUL characters' })
  name!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 10000 })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.description)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  @NotContains('\u0000', { message: 'description must not contain NUL characters' })
  description?: string | null;

  @ApiProperty({
    enum: UnitType,
    isArray: true,
    uniqueItems: true,
    maxItems: 4,
    description: 'Ordered by specialty priority; an empty array is allowed.',
  })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(4)
  @IsEnum(UnitType, { each: true })
  suggestedUnitTypes!: UnitType[];

  @ApiPropertyOptional({ default: true })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.isActive)
  @ValidateIf((_o, value: unknown) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ default: 0, minimum: 0, maximum: 2147483647 })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.displayOrder)
  @ValidateIf((_o, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  displayOrder?: number;
}

export class UpdateIncidentTypeDto extends PartialType(CreateIncidentTypeDto, {
  skipNullProperties: false,
}) {}

export class IncidentTypeQueryDto {
  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  isActive?: string;

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  includeInactive?: string;
}
