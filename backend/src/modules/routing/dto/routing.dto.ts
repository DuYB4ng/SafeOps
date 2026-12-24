import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsNumber, Max, Min } from 'class-validator';

function parseCoordinate({ obj, key }: { obj: Record<string, unknown>; key: string }): unknown {
  const raw = obj[key];
  if (typeof raw === 'number') return raw;
  if (typeof raw !== 'string') return Number.NaN;
  const trimmed = raw.trim();
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

function parseTileInteger({ obj, key }: { obj: Record<string, unknown>; key: string }): unknown {
  const raw = obj[key];
  if (typeof raw === 'number') return raw;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return Number.NaN;
  return Number(raw);
}

export class RoutingEmptyQueryDto {}

export class RoutingDirectionsQueryDto {
  @ApiProperty({ example: 10.7625, minimum: -90, maximum: 90 })
  @Transform(parseCoordinate)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  originLat!: number;

  @ApiProperty({ example: 106.66, minimum: -180, maximum: 180 })
  @Transform(parseCoordinate)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  originLng!: number;

  @ApiProperty({ example: 10.764, minimum: -90, maximum: 90 })
  @Transform(parseCoordinate)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  destinationLat!: number;

  @ApiProperty({ example: 106.661, minimum: -180, maximum: 180 })
  @Transform(parseCoordinate)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  destinationLng!: number;
}

export class TrafficTileParamsDto {
  @ApiProperty({ example: 15, minimum: 6, maximum: 19 })
  @Transform(parseTileInteger)
  @IsInt()
  @Min(6)
  @Max(19)
  z!: number;

  @ApiProperty({ example: 26089, minimum: 0 })
  @Transform(parseTileInteger)
  @IsInt()
  @Min(0)
  x!: number;

  @ApiProperty({ example: 15389, minimum: 0 })
  @Transform(parseTileInteger)
  @IsInt()
  @Min(0)
  y!: number;
}
