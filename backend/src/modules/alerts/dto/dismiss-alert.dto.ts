import { ApiProperty } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsOptional, IsString, NotContains } from 'class-validator';

export class DismissAlertDto {
  @ApiProperty()
  @Transform(({ obj, key }: TransformFnParams): unknown => {
    const value = (obj as Record<string, unknown>)[key];
    return typeof value === 'string' ? value.trim() : value;
  })
  @IsOptional()
  @IsString()
  @NotContains('\u0000')
  reason?: string | null;
}
