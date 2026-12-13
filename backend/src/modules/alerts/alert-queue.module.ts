import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IncidentsModule } from '../incidents/incidents.module';
import { AlertQueueController } from './alert-queue.controller';
import { AlertQueueService } from './alert-queue.service';
import { Alert } from './entities/alert.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Alert]), IncidentsModule],
  controllers: [AlertQueueController],
  providers: [AlertQueueService],
})
export class AlertQueueModule {}
