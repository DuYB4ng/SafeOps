import { Module } from '@nestjs/common';
import { AlertActionsController } from './alert-actions.controller';
import { AlertActionsService } from './alert-actions.service';

@Module({
  controllers: [AlertActionsController],
  providers: [AlertActionsService],
})
export class AlertActionsModule {}
