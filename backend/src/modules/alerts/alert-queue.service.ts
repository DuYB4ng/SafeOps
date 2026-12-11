import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AlertQueueQueryDto } from './dto/alert-queue-query.dto';
import { Alert } from './entities/alert.entity';

@Injectable()
export class AlertQueueService {
  constructor(@InjectRepository(Alert) private readonly alerts: Repository<Alert>) {}

  async list({ status, page, limit }: AlertQueueQueryDto) {
    const [alerts, total] = await this.alerts
      .createQueryBuilder('alert')
      .leftJoinAndSelect('alert.incidentType', 'incidentType')
      .where('alert.status = :status', { status })
      .orderBy(
        `CASE alert.priority
          WHEN 'CRITICAL' THEN 0 WHEN 'HIGH' THEN 1
          WHEN 'MEDIUM' THEN 2 WHEN 'LOW' THEN 3 ELSE 4 END`,
        'ASC',
      )
      .addOrderBy('alert.receivedAt', 'ASC')
      .addOrderBy('alert.id', 'ASC')
      .offset((page - 1) * limit)
      .limit(limit)
      .getManyAndCount();

    return {
      data: alerts.map((alert) => ({
        id: alert.id,
        source: alert.source,
        description: alert.description,
        status: alert.status,
        priority: alert.priority,
        incidentType: alert.incidentType
          ? {
              id: alert.incidentType.id,
              code: alert.incidentType.code,
              name: alert.incidentType.name,
            }
          : null,
        locationDescription: alert.locationDescription,
        receivedAt: alert.receivedAt,
        handledAt: alert.handledAt,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
