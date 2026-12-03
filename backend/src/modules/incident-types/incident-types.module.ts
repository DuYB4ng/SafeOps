import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IncidentType } from './entities/incident-type.entity';
import { IncidentTypesController } from './incident-types.controller';
import { IncidentTypesService } from './incident-types.service';

@Module({
  imports: [TypeOrmModule.forFeature([IncidentType])],
  controllers: [IncidentTypesController],
  providers: [IncidentTypesService],
  exports: [IncidentTypesService],
})
export class IncidentTypesModule {}
