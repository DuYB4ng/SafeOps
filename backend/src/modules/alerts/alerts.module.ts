import { Module } from '@nestjs/common';
import { IncidentTypesModule } from '../incident-types/incident-types.module';
import { UploadsModule } from '../uploads/uploads.module';
import { AlertsController } from './alerts.controller';
import { AlertsService } from './alerts.service';

@Module({
  imports: [IncidentTypesModule, UploadsModule],
  controllers: [AlertsController],
  providers: [AlertsService],
})
export class AlertsModule {}
