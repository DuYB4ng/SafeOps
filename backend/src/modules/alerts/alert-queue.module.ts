import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlertQueueController } from './alert-queue.controller';
import { AlertQueueService } from './alert-queue.service';
import { Alert } from './entities/alert.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Alert])],
  controllers: [AlertQueueController],
  providers: [AlertQueueService],
})
export class AlertQueueModule {}
