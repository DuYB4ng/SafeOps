import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { IncidentLogsModule } from '../incident-logs/incident-logs.module';
import { IncidentTypesModule } from '../incident-types/incident-types.module';
import { IncidentsModule } from '../incidents/incidents.module';
import { AutomatedAlertsController } from './automated-alerts.controller';
import { AlertIntakeService } from './alert-intake.service';
import { Alert } from './entities/alert.entity';
import { ManualAlertsController } from './manual-alerts.controller';

@Module({
  imports: [
    AuthModule,
    IncidentLogsModule,
    IncidentTypesModule,
    IncidentsModule,
    TypeOrmModule.forFeature([Alert]),
  ],
  controllers: [AutomatedAlertsController, ManualAlertsController],
  providers: [AlertIntakeService],
})
export class AlertIntakeModule {}
