import { ConflictException, Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { generateIncidentCode } from '../../common/utils/code-generator.util';
import { Incident } from './entities/incident.entity';

@Injectable()
export class IncidentCodeService {
  async next(manager: EntityManager, at: Date): Promise<string> {
    if (!manager.queryRunner?.isTransactionActive)
      throw new Error('Incident code allocation requires a transaction');
    const prefix = generateIncidentCode(at, 1).slice(0, -4);
    // Shared by all producers. Soft-deleted codes are never reused. No extra counter table.
    await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
      `safeops.code.${prefix}`,
    ]);
    const result = await manager
      .getRepository(Incident)
      .createQueryBuilder('incident')
      .withDeleted()
      .select('MAX(incident.code)', 'code')
      .where('incident.code ~ :pattern', { pattern: `^${prefix}[0-9]{4}$` })
      .andWhere('incident.code BETWEEN :first AND :last', {
        first: `${prefix}0001`,
        last: `${prefix}9999`,
      })
      .getRawOne<{ code: string | null }>();
    const sequence = result?.code ? Number(result.code.slice(-4)) + 1 : 1;
    if (sequence > 9999)
      throw new ConflictException({
        code: 'INCIDENT_CODE_EXHAUSTED',
        message: 'Daily incident code capacity reached',
      });
    return generateIncidentCode(at, sequence);
  }
}
