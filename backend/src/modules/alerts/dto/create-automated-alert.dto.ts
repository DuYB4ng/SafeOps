import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsEnum,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  NotContains,
} from 'class-validator';
import { IncidentPriority } from '../../../common/enums';

function originalValue({ obj, key }: TransformFnParams): unknown {
  return (obj as Record<string, unknown>)[key];
}

function trimmedString(params: TransformFnParams): unknown {
  const value = originalValue(params);
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateAutomatedAlertDto {
  @ApiProperty()
  @Transform(trimmedString)
  @IsString()
  @IsNotEmpty()
  @NotContains('\u0000')
  description!: string;

  @ApiPropertyOptional({ pattern: '^[A-Z0-9_]{1,50}$' })
  @Transform(trimmedString)
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9_]{1,50}$/)
  incidentTypeCode?: string;

  @ApiPropertyOptional({ enum: IncidentPriority })
  @Transform(originalValue)
  @IsOptional()
  @IsEnum(IncidentPriority)
  priority?: IncidentPriority;

  @ApiProperty({ minimum: -90, maximum: 90 })
  @Transform(originalValue)
  @IsNumber()
  @IsLatitude()
  latitude!: number;

  @ApiProperty({ minimum: -180, maximum: 180 })
  @Transform(originalValue)
  @IsNumber()
  @IsLongitude()
  longitude!: number;

  @ApiPropertyOptional({ maxLength: 500 })
  @Transform(trimmedString)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @NotContains('\u0000')
  locationDescription?: string;
}
