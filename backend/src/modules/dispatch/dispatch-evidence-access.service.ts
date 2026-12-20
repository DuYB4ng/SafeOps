import { Injectable, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { DispatchAttachment } from './entities/dispatch-attachment.entity';

@Injectable()
export class DispatchEvidenceAccessService {
  constructor(private readonly db: DataSource) {}

  async ownerForRead(uploadId: string, actor: AuthenticatedUser): Promise<string | null> {
    if (![UserRole.OPERATOR, UserRole.COMMANDER, UserRole.RESPONDER].includes(actor.role))
      return null;
    if (actor.role === UserRole.RESPONDER && !actor.unitId) return null;
    const query = this.db
      .getRepository(DispatchAttachment)
      .createQueryBuilder('attachment')
      .innerJoin('attachment.dispatch', 'dispatch')
      .select('attachment.uploadedById', 'ownerId')
      .where('attachment.filePath = :path', { path: `/api/v1/uploads/${uploadId}` });
    if (actor.role === UserRole.RESPONDER)
      query.andWhere('dispatch.unitId = :unitId', { unitId: actor.unitId });
    const row = await query.getRawOne<{ ownerId: string }>();
    return row?.ownerId ?? null;
  }
}

// Does not import the Dispatch workflow, so Uploads -> access and Dispatch -> Uploads stay acyclic.
@Module({ providers: [DispatchEvidenceAccessService], exports: [DispatchEvidenceAccessService] })
export class DispatchEvidenceAccessModule {}
