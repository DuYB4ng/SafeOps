import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThanOrEqual, MoreThanOrEqual, Not, Or, Repository } from 'typeorm';
import { AlertStatus, type UserRole } from '../../common/enums';
import type { TransitionRule } from '../../common/state-machine/transition-rule';
import { boundingBox, haversineDistanceMeters } from '../../common/utils/geo.util';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { IncidentsReadService } from '../incidents/incidents-read.service';
import {
  findNearbyAlertDuplicates,
  MAX_DUPLICATE_DISTANCE_METERS,
  MAX_DUPLICATE_TIME_DIFFERENCE_MS,
} from './alert-duplicates';
import { ALERT_TRANSITIONS } from './alert-transitions';
import type { AlertQueueQueryDto } from './dto/alert-queue-query.dto';
import { Alert } from './entities/alert.entity';

@Injectable()
export class AlertQueueService {
  constructor(
    @InjectRepository(Alert) private readonly alerts: Repository<Alert>,
    private readonly incidents: IncidentsReadService,
  ) {}

  async checkDuplicate(id: string, actor: AuthenticatedUser) {
    const reference = await this.alerts.findOneBy({ id });
    if (!reference) throw new NotFoundException('Alert not found.');
    if (!reference.incidentTypeId) return { alerts: [], incidents: [] };

    const time = reference.receivedAt.getTime();
    const from = new Date(time - MAX_DUPLICATE_TIME_DIFFERENCE_MS);
    const through = new Date(time + MAX_DUPLICATE_TIME_DIFFERENCE_MS);
    const box = boundingBox(reference, MAX_DUPLICATE_DISTANCE_METERS);
    const longitude =
      box.minLongitude <= box.maxLongitude
        ? Between(box.minLongitude, box.maxLongitude)
        : Or(MoreThanOrEqual(box.minLongitude), LessThanOrEqual(box.maxLongitude));
    const [alertCandidates, incidentCandidates] = await Promise.all([
      this.alerts.findBy({
        id: Not(id),
        status: AlertStatus.NEW,
        incidentTypeId: reference.incidentTypeId,
        receivedAt: Between(from, through),
        latitude: Between(box.minLatitude, box.maxLatitude),
        longitude,
      }),
      this.incidents.findAlertDuplicateCandidates(
        actor,
        reference.incidentTypeId,
        from,
        through,
        box,
      ),
    ]);
    const alertDistances = new Map(
      findNearbyAlertDuplicates(reference, alertCandidates).map(
        ({ id: alertId, distanceMeters }) => [alertId, distanceMeters],
      ),
    );
    const alerts = alertCandidates.flatMap(({ id: alertId, description, receivedAt }) => {
      const distanceMeters = alertDistances.get(alertId);
      return distanceMeters === undefined
        ? []
        : [{ id: alertId, description, receivedAt, distanceMeters }];
    });
    const incidents = incidentCandidates.flatMap((candidate) => {
      const distanceMeters = haversineDistanceMeters(reference, candidate);
      const { id: incidentId, code, title, status, createdAt } = candidate;
      return distanceMeters <= MAX_DUPLICATE_DISTANCE_METERS
        ? [{ id: incidentId, code, title, status, createdAt, distanceMeters }]
        : [];
    });
    const compare = (a: { id: string; distanceMeters: number }, b: typeof a) =>
      a.distanceMeters - b.distanceMeters || a.id.localeCompare(b.id);
    return { alerts: alerts.sort(compare), incidents: incidents.sort(compare) };
  }

  async list({ status, page, limit }: AlertQueueQueryDto, actor: AuthenticatedUser) {
    const allowedActions = Object.entries<TransitionRule<AlertStatus, UserRole>>(ALERT_TRANSITIONS)
      .filter(([, rule]) => rule.from.includes(status) && rule.roles.includes(actor.role))
      .map(([action]) => action.toUpperCase());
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
        confirmSlaBreachedAt: alert.confirmSlaBreachedAt,
        allowedActions,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
