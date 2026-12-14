import { ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  NotContains,
  ValidateIf,
} from 'class-validator';
import { CreateAutomatedAlertDto } from './create-automated-alert.dto';

function rawValue({ obj, key }: TransformFnParams): unknown {
  return (obj as Record<string, unknown>)[key];
}

export class CreateManualAlertDto extends OmitType(CreateAutomatedAlertDto, [
  'incidentTypeCode',
] as const) {
  @ApiPropertyOptional()
  @Transform(rawValue)
  @IsOptional()
  @IsUUID()
  incidentTypeId?: string;

  @ApiPropertyOptional({ default: false })
  @Transform(rawValue)
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  confirmImmediately?: boolean;

  @ApiPropertyOptional({ maxLength: 255 })
  @Transform((params: TransformFnParams): unknown => {
    const value = rawValue(params);
    return typeof value === 'string' ? value.trim() : value;
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @NotContains('\u0000')
  title?: string;
}
