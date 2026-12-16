import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum } from 'class-validator';

export enum StatisticsPeriod {
  DAY = 'day',
  WEEK = 'week',
  MONTH = 'month',
}

export class StatisticsQueryDto {
  @ApiPropertyOptional({ enum: StatisticsPeriod, default: StatisticsPeriod.WEEK })
  @Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) => obj[key])
  @IsEnum(StatisticsPeriod)
  period: StatisticsPeriod = StatisticsPeriod.WEEK;
}

export class StatisticsOverviewQueryDto {}
