import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Injectable,
  Param,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  UploadedFile,
  UseInterceptors,
  type CallHandler,
  type ExecutionContext,
  type StreamableFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Observable } from 'rxjs';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { MAX_EVIDENCE_BYTES, type EvidenceFile } from './evidence-image';
import { UploadsService } from './uploads.service';
import { DispatchEvidenceAccessService } from '../dispatch/dispatch-evidence-access.service';
import { AlertEvidenceAccessService } from '../alerts/alert-evidence-access.service';

@Injectable()
class EvidenceFileInterceptor extends FileInterceptor('file', {
  // Busboy rejects at its limit. The service validates the exact inclusive cap.
  limits: { fileSize: MAX_EVIDENCE_BYTES + 1, files: 1, fields: 0, parts: 2 },
}) {
  override async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    try {
      return await super.intercept(context, next);
    } catch (error) {
      if (error instanceof PayloadTooLargeException) {
        throw new BadRequestException('A single image up to 5 MiB is required.');
      }
      throw error;
    }
  }
}

@ApiTags('uploads')
@ApiBearerAuth()
@Controller('uploads')
export class UploadsController {
  constructor(
    private readonly uploads: UploadsService,
    private readonly dispatchEvidence: DispatchEvidenceAccessService,
    private readonly alertEvidence: AlertEvidenceAccessService,
  ) {}

  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(EvidenceFileInterceptor)
  create(@CurrentUser() user: AuthenticatedUser, @UploadedFile() file?: EvidenceFile) {
    return this.uploads.create(user.id, file);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  async read(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
  ): Promise<StreamableFile> {
    const canonical = id.toLowerCase();
    const linkedOwner =
      (await this.alertEvidence.ownerForRead(canonical, user)) ??
      (await this.dispatchEvidence.ownerForRead(canonical, user));
    return this.uploads.read(linkedOwner ?? user.id, canonical);
  }
}
