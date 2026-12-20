import { Module } from '@nestjs/common';
import { IncidentsModule } from '../incidents/incidents.module';
import { IncidentLogsModule } from '../incident-logs/incident-logs.module';
import { UnitIncidentModule } from '../units/unit-incident.service';
import { UploadsModule } from '../uploads/uploads.module';
import { UsersModule } from '../users/users.module';
import { DispatchIncidentModule } from './dispatch-incident.service';
import { DispatchController } from './dispatch.controller';
import { DispatchReadService } from './dispatch-read.service';
import { DispatchService } from './dispatch.service';

@Module({
  imports: [
    IncidentsModule,
    IncidentLogsModule,
    UnitIncidentModule,
    UploadsModule,
    UsersModule,
    DispatchIncidentModule,
  ],
  controllers: [DispatchController],
  providers: [DispatchReadService, DispatchService],
})
export class DispatchModule {}
