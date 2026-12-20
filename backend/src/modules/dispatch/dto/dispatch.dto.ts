import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  NotContains,
  ValidateIf,
} from 'class-validator';
import { DispatchStatus } from '../../../common/enums';
import { PaginationQueryDto } from '../../../shared/dto/pagination-query.dto';

function Raw(trim = false) {
  return Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
    const value = obj[key];
    return trim && typeof value === 'string' ? value.trim() : value;
  });
}

export class DispatchVersionDto {
  @ApiPropertyOptional({ minimum: 1 })
  @Raw()
  @ValidateIf((_o, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  version?: number;
}

export class CreateDispatchDto {
  @ApiProperty({ format: 'uuid' })
  @Raw()
  @IsUUID()
  incidentId!: string;

  @ApiProperty({ format: 'uuid' })
  @Raw()
  @IsUUID()
  unitId!: string;

  @ApiPropertyOptional({ maxLength: 10000 })
  @Raw(true)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  @NotContains('\u0000')
  instruction?: string | null;

  @ApiPropertyOptional({ minimum: 1 })
  @Raw()
  @ValidateIf((_o, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  incidentVersion?: number;

  @ApiPropertyOptional({ minimum: 1 })
  @Raw()
  @ValidateIf((_o, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  unitVersion?: number;
}

export class DispatchReasonDto extends DispatchVersionDto {
  @ApiPropertyOptional({ description: 'Required by business rule; missing/blank returns 422.' })
  @Raw(true)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  @NotContains('\u0000')
  reason?: string | null;
}

export class DoneDispatchDto extends DispatchVersionDto {
  @ApiPropertyOptional({ maxLength: 10000 })
  @Raw(true)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  @NotContains('\u0000')
  resultNote?: string | null;

  @ApiPropertyOptional({ type: [String], maxItems: 5 })
  @Raw()
  @ValidateIf((_o, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(5)
  @ArrayUnique((value: unknown) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsUUID('7', { each: true })
  attachmentIds?: string[];
}

export class MyTasksQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: DispatchStatus })
  @IsOptional()
  @IsEnum(DispatchStatus)
  status?: DispatchStatus;
}
