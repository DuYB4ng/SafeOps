import { Module } from '@nestjs/common';
import { UploadsController } from './uploads.controller';
import { UploadsService } from './uploads.service';
import { DispatchEvidenceAccessModule } from '../dispatch/dispatch-evidence-access.service';
import { AlertEvidenceAccessModule } from '../alerts/alert-evidence-access.service';

@Module({
  imports: [DispatchEvidenceAccessModule, AlertEvidenceAccessModule],
  controllers: [UploadsController],
  providers: [UploadsService],
  exports: [UploadsService],
})
export class UploadsModule {}
