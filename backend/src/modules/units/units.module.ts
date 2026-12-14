import { Module } from '@nestjs/common';
import { DispatchIncidentModule } from '../dispatch/dispatch-incident.service';
import { IncidentsModule } from '../incidents/incidents.module';
import { UsersModule } from '../users/users.module';
import { UnitsController } from './units.controller';
import { UnitsService } from './units.service';

@Module({
  imports: [DispatchIncidentModule, IncidentsModule, UsersModule],
  controllers: [UnitsController],
  providers: [UnitsService],
  exports: [UnitsService],
})
export class UnitsModule {}
