import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AlertStatisticsReadService } from '../alerts/alert-statistics-read.service';
import { IncidentStatisticsReadService } from '../incidents/incident-statistics-read.service';
import { UnitStatisticsReadService } from '../units/unit-statistics-read.service';
import { StatisticsPeriod } from './dto/statistics-query.dto';
import { percentage, statisticsWindow, type StatisticsWindow } from './statistics-window';

@Injectable()
export class StatisticsService {
  constructor(
    private readonly db: DataSource,
    private readonly alerts: AlertStatisticsReadService,
    private readonly incidents: IncidentStatisticsReadService,
    private readonly units: UnitStatisticsReadService,
  ) {}

  overview() {
    return this.snapshot(StatisticsPeriod.WEEK, async (manager) => {
      const alerts = await this.alerts.overview(manager);
      const incidents = await this.incidents.overview(manager);
      const units = await this.units.overview(manager);
      return {
        activeIncidentsCount: incidents.active,
        pendingAlertsCount: alerts.pending,
        availableUnitsCount: units.available,
        busyUnitsCount: units.busy,
        criticalIncidentsCount: incidents.critical,
        slaBreachedCount: alerts.breached + incidents.breached,
      };
    });
  }

  byType(period: StatisticsPeriod) {
    return this.snapshot(period, (manager, window) => this.incidents.byType(manager, window));
  }

  timeline(period: StatisticsPeriod) {
    return this.snapshot(period, async (manager, window) => {
      const counts = new Map(
        (await this.incidents.timeline(manager, window)).map((r) => [r.date, r.count]),
      );
      return window.dates.map((date) => ({ date, count: counts.get(date) ?? 0 }));
    });
  }

  breaches(period: StatisticsPeriod) {
    return this.snapshot(period, async (manager, window) => {
      const items = [
        ...(await this.alerts.breaches(manager, window)),
        ...(await this.incidents.breaches(manager, window)),
      ];
      return items.sort(
        (a, b) =>
          a.dueAt.localeCompare(b.dueAt) ||
          a.kind.localeCompare(b.kind) ||
          (a.alertId ?? a.incidentId!).localeCompare(b.alertId ?? b.incidentId!),
      );
    });
  }

  responseTimes(period: StatisticsPeriod) {
    return this.snapshot(period, async (manager, window) => {
      const alerts = await this.alerts.responseMetrics(manager, window);
      const incidents = await this.incidents.responseMetrics(manager, window);
      const eligible = alerts.eligible + incidents.eligible;
      const breached = alerts.breached + incidents.breached;
      return {
        averageConfirmMinutes: alerts.average,
        averageDispatchMinutes: incidents.dispatch,
        averageOnSceneMinutes: incidents.onScene,
        averageResolutionMinutes: incidents.resolution,
        slaComplianceRatePercent: percentage(eligible - breached, eligible),
        slaBreachRatePercent: percentage(breached, eligible),
        falseAlarmRatePercent: percentage(alerts.dismissed, alerts.handled),
      };
    });
  }

  private async snapshot<T>(
    period: StatisticsPeriod,
    read: (manager: EntityManager, window: StatisticsWindow) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.db.transaction('REPEATABLE READ', async (manager) => {
        await manager.query('SET TRANSACTION READ ONLY');
        const [{ now }] = await manager.query<[{ now: Date }]>('SELECT CURRENT_TIMESTAMP AS now');
        return read(manager, statisticsWindow(period, now));
      });
    } catch {
      // Never expose SQL or connection details through aggregate endpoints.
      throw new InternalServerErrorException('Statistics are temporarily unavailable');
    }
  }
}
