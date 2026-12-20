import { Module } from '@nestjs/common';
import { IncidentLogsModule } from '../incident-logs/incident-logs.module';
import { IncidentsModule } from '../incidents/incidents.module';
import { AlertActionsController } from './alert-actions.controller';
import { AlertActionsService } from './alert-actions.service';

@Module({
  imports: [IncidentsModule, IncidentLogsModule],
  controllers: [AlertActionsController],
  providers: [AlertActionsService],
})
export class AlertActionsModule {}
