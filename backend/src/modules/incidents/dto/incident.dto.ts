import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  NotContains,
  ValidateIf,
} from 'class-validator';
import { IncidentPriority, IncidentStatus } from '../../../common/enums';
import { PaginationQueryDto } from '../../../shared/dto/pagination-query.dto';

// Retain original JSON types despite global implicit conversion.
function Raw(trim = false) {
  return Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
    const value = obj[key];
    return trim && typeof value === 'string' ? value.trim() : value;
  });
}

export class CreateIncidentDto {
  @ApiProperty({ maxLength: 255 })
  @Raw(true)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @NotContains('\u0000')
  title!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 10000 })
  @Raw()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  @NotContains('\u0000')
  description?: string | null;

  @ApiProperty({ format: 'uuid' })
  @Raw()
  @IsUUID()
  incidentTypeId!: string;

  @ApiProperty({ enum: IncidentPriority })
  @Raw()
  @IsEnum(IncidentPriority)
  priority!: IncidentPriority;

  @ApiProperty({ minimum: -90, maximum: 90 })
  @Raw()
  @IsNumber({ maxDecimalPlaces: 7 })
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty({ minimum: -180, maximum: 180 })
  @Raw()
  @IsNumber({ maxDecimalPlaces: 7 })
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiPropertyOptional({ nullable: true, maxLength: 500 })
  @Raw(true)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @NotContains('\u0000')
  locationDescription?: string | null;
}

export class UpdateIncidentDto extends PartialType(
  OmitType(CreateIncidentDto, ['priority'] as const),
  { skipNullProperties: false },
) {
  @ApiProperty({ minimum: 1, description: 'Expected version from Incident detail.' })
  @Raw()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  version!: number;
}

export class IncidentVersionDto {
  @ApiPropertyOptional({ minimum: 1 })
  @Raw()
  @ValidateIf((_o, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  version?: number;
}

export class IncidentReasonDto extends IncidentVersionDto {
  @ApiPropertyOptional({
    maxLength: 10000,
    description: 'Required by business rule; missing or blank returns 422.',
  })
  @Raw(true)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  @NotContains('\u0000')
  reason?: string | null;
}

export class ChangeIncidentPriorityDto {
  @ApiProperty({ minimum: 1 })
  @Raw()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  version!: number;

  @ApiProperty({ enum: IncidentPriority })
  @Raw()
  @IsEnum(IncidentPriority)
  priority!: IncidentPriority;

  @ApiPropertyOptional({
    maxLength: 10000,
    description: 'Required; missing or blank returns 422 REASON_REQUIRED.',
  })
  @Raw(true)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  @NotContains('\u0000')
  reason?: string | null;
}

export class CloseIncidentDto extends IncidentVersionDto {
  @ApiPropertyOptional({
    maxLength: 10000,
    description: 'Required; missing or blank returns 422 RESOLUTION_REQUIRED.',
  })
  @Raw(true)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  @NotContains('\u0000')
  resolutionNote?: string | null;
}

export class IncidentQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: IncidentStatus })
  @IsOptional()
  @IsEnum(IncidentStatus)
  status?: IncidentStatus;

  @ApiPropertyOptional({ enum: IncidentPriority })
  @IsOptional()
  @IsEnum(IncidentPriority)
  priority?: IncidentPriority;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  typeId?: string;

  @ApiPropertyOptional({ maxLength: 255 })
  @Raw(true)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @NotContains('\u0000')
  search?: string;

  @ApiPropertyOptional({ description: 'ISO 8601 inclusive createdAt lower bound.' })
  @IsOptional()
  @IsISO8601({ strict: true })
  startDate?: string;

  @ApiPropertyOptional({ description: 'ISO 8601 inclusive createdAt upper bound.' })
  @IsOptional()
  @IsISO8601({ strict: true })
  endDate?: string;
}
