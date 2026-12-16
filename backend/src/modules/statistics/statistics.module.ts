import { Module } from '@nestjs/common';
import { AlertStatisticsReadModule } from '../alerts/alert-statistics-read.service';
import { IncidentStatisticsReadModule } from '../incidents/incident-statistics-read.service';
import { UnitStatisticsReadModule } from '../units/unit-statistics-read.service';
import { StatisticsController } from './statistics.controller';
import { StatisticsService } from './statistics.service';

@Module({
  imports: [AlertStatisticsReadModule, IncidentStatisticsReadModule, UnitStatisticsReadModule],
  controllers: [StatisticsController],
  providers: [StatisticsService],
})
export class StatisticsModule {}
