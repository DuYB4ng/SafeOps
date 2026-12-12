import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  NotContains,
} from 'class-validator';
import { UnitStatus, UnitType } from '../../../common/enums';
import { PaginationQueryDto } from '../../../shared/dto/pagination-query.dto';

function Raw(trim = false) {
  return Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
    const value = obj[key];
    return trim && typeof value === 'string' ? value.trim() : value;
  });
}

export class UnitLocationDto {
  @ApiPropertyOptional({ nullable: true, minimum: -90, maximum: 90 })
  @Raw()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 7 })
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @ApiPropertyOptional({ nullable: true, minimum: -180, maximum: 180 })
  @Raw()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 7 })
  @Min(-180)
  @Max(180)
  longitude?: number | null;
}

export class CreateUnitDto extends UnitLocationDto {
  @ApiProperty({ maxLength: 255 })
  @Raw(true)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @NotContains('\u0000')
  name!: string;

  @ApiProperty({ enum: UnitType })
  @Raw()
  @IsEnum(UnitType)
  type!: UnitType;

  @ApiPropertyOptional({ nullable: true, maxLength: 255 })
  @Raw(true)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @NotContains('\u0000')
  area?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 255 })
  @Raw(true)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @NotContains('\u0000')
  contactInfo?: string | null;
}

export class UpdateUnitDto extends PartialType(
  OmitType(CreateUnitDto, ['latitude', 'longitude'] as const),
  { skipNullProperties: false },
) {
  @ApiProperty({ minimum: 1 })
  @Raw()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  version!: number;
}

export class UpdateUnitLocationDto extends UnitLocationDto {
  @ApiProperty({ minimum: 1 })
  @Raw()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  version!: number;
}

export class UpdateUnitStatusDto extends OmitType(UpdateUnitLocationDto, [
  'latitude',
  'longitude',
] as const) {
  @ApiProperty({ enum: [UnitStatus.AVAILABLE, UnitStatus.OFFLINE] })
  @Raw()
  @IsEnum({ AVAILABLE: UnitStatus.AVAILABLE, OFFLINE: UnitStatus.OFFLINE })
  status!: UnitStatus.AVAILABLE | UnitStatus.OFFLINE;
}

export class UnitQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: UnitType })
  @IsOptional()
  @IsEnum(UnitType)
  type?: UnitType;

  @ApiPropertyOptional({ enum: UnitStatus })
  @IsOptional()
  @IsEnum(UnitStatus)
  status?: UnitStatus;

  @ApiPropertyOptional({ maxLength: 255 })
  @Raw(true)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @NotContains('\u0000')
  search?: string;
}

export class UnitSuggestionsQueryDto {
  @ApiProperty({ format: 'uuid' })
  @Raw()
  @IsUUID()
  incidentId!: string;
}
