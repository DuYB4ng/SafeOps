import { Module } from '@nestjs/common';
import { AlertIncidentLinksModule } from '../alerts/alert-incident-links.service';
import { DispatchIncidentModule } from '../dispatch/dispatch-incident.service';
import { IncidentLogsModule } from '../incident-logs/incident-logs.module';
import { IncidentTypesModule } from '../incident-types/incident-types.module';
import { IncidentAccessService } from './incident-access.service';
import { IncidentCodeService } from './incident-code.service';
import { IncidentEffectsService } from './incident-effects.service';
import { IncidentsController } from './incidents.controller';
import { IncidentsReadService } from './incidents-read.service';
import { IncidentsService } from './incidents.service';

@Module({
  imports: [
    AlertIncidentLinksModule,
    DispatchIncidentModule,
    IncidentLogsModule,
    IncidentTypesModule,
  ],
  controllers: [IncidentsController],
  providers: [
    IncidentAccessService,
    IncidentCodeService,
    IncidentEffectsService,
    IncidentsReadService,
    IncidentsService,
  ],
  exports: [
    IncidentsService,
    IncidentsReadService,
    IncidentAccessService,
    IncidentCodeService,
    IncidentEffectsService,
  ],
})
export class IncidentsModule {}
