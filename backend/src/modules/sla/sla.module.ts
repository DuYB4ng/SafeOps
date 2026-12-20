import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AlertSlaModule } from '../alerts/alert-sla.service';
import { IncidentSlaModule } from '../incidents/incident-sla.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { UsersModule } from '../users/users.module';
import { SlaService } from './sla.service';

@Module({
  imports: [
    ScheduleModule.forRoot({ cronJobs: process.env.NODE_ENV !== 'test' }),
    AlertSlaModule,
    IncidentSlaModule,
    UsersModule,
    NotificationsModule,
  ],
  providers: [SlaService],
  exports: [SlaService],
})
export class SlaModule {}
