import { Injectable, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AlertSource, UserRole } from '../../common/enums';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { AlertAttachment } from './entities/alert-attachment.entity';

@Injectable()
export class AlertEvidenceAccessService {
  constructor(private readonly db: DataSource) {}

  async ownerForRead(uploadId: string, actor: AuthenticatedUser): Promise<string | null> {
    if (![UserRole.OPERATOR, UserRole.COMMANDER].includes(actor.role)) return null;
    const row = await this.db
      .getRepository(AlertAttachment)
      .createQueryBuilder('attachment')
      .innerJoin('attachment.alert', 'alert')
      .select('alert.reporterId', 'ownerId')
      .where('attachment.filePath = :path', { path: `/api/v1/uploads/${uploadId}` })
      .andWhere('alert.source = :source', { source: AlertSource.REPORTER })
      .andWhere('alert.deletedAt IS NULL')
      .getRawOne<{ ownerId: string | null }>();
    return row?.ownerId ?? null;
  }
}

// Only reads linked evidence; does not import Alert intake or Uploads workflows.
@Module({ providers: [AlertEvidenceAccessService], exports: [AlertEvidenceAccessService] })
export class AlertEvidenceAccessModule {}
