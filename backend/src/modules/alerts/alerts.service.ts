import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource, In, MoreThan, QueryFailedError } from 'typeorm';
import { v7 as uuid } from 'uuid';
import { AlertSource, AlertStatus, UserRole } from '../../common/enums';
import { DomainEvents, type AlertCreatedEvent } from '../../common/events/domain-events';
import { IncidentTypesService } from '../incident-types/incident-types.service';
import { UploadsService } from '../uploads/uploads.service';
import type { CreateReporterAlertDto } from './dto/create-reporter-alert.dto';
import type { MyReportsQueryDto } from './dto/my-reports-query.dto';
import { Alert } from './entities/alert.entity';
import { AlertAttachment } from './entities/alert-attachment.entity';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';

@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);

  constructor(
    private readonly db: DataSource,
    private readonly uploads: UploadsService,
    private readonly catalog: IncidentTypesService,
    private readonly events: EventEmitter2,
  ) {}

  async createReport(reporterId: string, input: CreateReporterAlertDto) {
    const incidentType = input.incidentTypeId
      ? await this.catalog.detail(input.incidentTypeId, UserRole.REPORTER)
      : null;
    const created = await this.db.transaction(async (manager) => {
      // Serialize rate-limit decisions for the same reporter across processes.
      await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
        `reporter-alert:${reporterId}`,
      ]);
      const recent = await manager.count(Alert, {
        withDeleted: true,
        where: {
          reporterId,
          source: AlertSource.REPORTER,
          receivedAt: MoreThan(new Date(Date.now() - 60_000)),
        },
      });
      if (recent >= 5)
        throw new HttpException(
          { code: 'RATE_LIMIT_EXCEEDED', message: 'Too many reports. Try again shortly.' },
          HttpStatus.TOO_MANY_REQUESTS,
        );

      const images = await Promise.all(
        (input.attachmentIds ?? []).map(async (id) => {
          try {
            return await this.uploads.describeOwned(reporterId, id.toLowerCase());
          } catch (error) {
            if (error instanceof NotFoundException)
              throw new BadRequestException('An attachment is unavailable.');
            throw error;
          }
        }),
      );
      const report = await manager.save(
        manager.create(Alert, {
          reporterId,
          source: AlertSource.REPORTER,
          status: AlertStatus.NEW,
          description: input.description,
          latitude: input.latitude,
          longitude: input.longitude,
          locationDescription: input.locationDescription?.trim() || null,
          incidentTypeId: incidentType?.id ?? null,
          priority: input.priority ?? null,
        }),
      );
      if (images.length) {
        try {
          await manager.insert(
            AlertAttachment,
            images.map((image) => ({ ...image, alertId: report.id })),
          );
        } catch (error) {
          if (
            error instanceof QueryFailedError &&
            (error.driverError as { code?: string }).code === '23505'
          ) {
            throw new ConflictException({
              code: 'ATTACHMENT_ALREADY_LINKED',
              message: 'An attachment is already linked to a report.',
            });
          }
          throw error;
        }
      }
      report.incidentType = incidentType;
      return { report, images };
    });
    const { report, images } = created;
    const event: AlertCreatedEvent = {
      eventId: uuid(),
      occurredAt: new Date().toISOString(),
      alertId: report.id,
      source: report.source,
      type: incidentType?.code,
      priority: report.priority ?? undefined,
      location: { lat: report.latitude, lng: report.longitude },
      summary: 'Có báo cáo mới từ người báo cáo',
      receivedAt: report.receivedAt.toISOString(),
    };
    await this.events
      .emitAsync(DomainEvents.ALERT_CREATED, event)
      .catch(() =>
        this.logger.error(
          { eventName: DomainEvents.ALERT_CREATED, eventId: event.eventId },
          'Post-commit event delivery failed',
        ),
      );
    return this.dto(report, images);
  }

  async myReports(reporterId: string, filters: MyReportsQueryDto) {
    const { page, limit, status, incidentTypeId, from, before } = filters;
    const query = this.db
      .getRepository(Alert)
      .createQueryBuilder('alert')
      .leftJoinAndSelect('alert.incidentType', 'type')
      .where('alert.reporter_id = :reporterId', { reporterId })
      .andWhere('alert.source = :source', { source: AlertSource.REPORTER });
    if (status) query.andWhere('alert.status = :status', { status });
    if (incidentTypeId)
      query.andWhere('alert.incident_type_id = :incidentTypeId', { incidentTypeId });
    if (from) query.andWhere('alert.received_at >= :from', { from });
    if (before) query.andWhere('alert.received_at < :before', { before });
    const search = filters.q?.trim();
    if (search)
      query.andWhere(
        '(CAST(alert.id AS text) ILIKE :pattern OR alert.description ILIKE :pattern OR alert.location_description ILIKE :pattern)',
        { pattern: `%${search.replace(/[\\%_]/g, '\\$&')}%` },
      );
    const [reports, total] = await query
      .orderBy('alert.receivedAt', 'DESC')
      .addOrderBy('alert.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    const ids = reports.map((report) => report.id);
    const images = ids.length
      ? await this.db.getRepository(AlertAttachment).find({
          where: { alertId: In(ids) },
          order: { createdAt: 'ASC', id: 'ASC' },
        })
      : [];
    return {
      data: reports.map((report) =>
        this.dto(
          report,
          images.filter((image) => image.alertId === report.id),
        ),
      ),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async detail(actor: AuthenticatedUser, id: string) {
    if (![UserRole.REPORTER, UserRole.OPERATOR, UserRole.COMMANDER].includes(actor.role))
      throw new ForbiddenException();
    const report = await this.db.getRepository(Alert).findOne({
      where: {
        id,
        ...(actor.role === UserRole.REPORTER
          ? { reporterId: actor.id, source: AlertSource.REPORTER }
          : {}),
      },
      relations: { incidentType: true },
    });
    if (!report) throw new NotFoundException('Report not found.');
    const images = await this.db.getRepository(AlertAttachment).find({
      where: { alertId: report.id },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    return this.dto(report, images);
  }

  private dto(
    report: Alert,
    images: Pick<AlertAttachment, 'id' | 'filePath' | 'originalName' | 'fileSize' | 'mimeType'>[],
  ) {
    const { incidentType } = report;
    return {
      id: report.id,
      source: report.source,
      status: report.status,
      description: report.description,
      latitude: report.latitude,
      longitude: report.longitude,
      receivedAt: report.receivedAt,
      locationDescription: report.locationDescription,
      priority: report.priority,
      incidentType: incidentType
        ? { id: incidentType.id, code: incidentType.code, name: incidentType.name }
        : null,
      incidentId: report.incidentId,
      dismissReason: report.dismissReason,
      handledAt: report.handledAt,
      attachments: images.map(({ id, filePath, originalName, fileSize, mimeType }) => ({
        id,
        filePath,
        originalName,
        fileSize,
        mimeType,
      })),
    };
  }
}
