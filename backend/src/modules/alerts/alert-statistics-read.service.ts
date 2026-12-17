import { Injectable, Module } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { SLA_MINUTES } from '../sla/sla.constants';
import { rounded, type SlaCase, type StatisticsWindow } from '../statistics/statistics-window';

// Static SQL from the same constants as the E8 scanner, never from request input.
const limit = `(CASE COALESCE(priority, 'MEDIUM') ${Object.entries(SLA_MINUTES)
  .map(([priority, minutes]) => `WHEN '${priority}' THEN ${minutes.CONFIRM}`)
  .join(' ')} END) * INTERVAL '1 minute'`;
const backlog = "status = 'NEW' AND confirm_sla_breached_at IS NOT NULL";

@Injectable()
export class AlertStatisticsReadService {
  async overview(manager: EntityManager) {
    const [row] = await manager.query<[{ pending: string; breached: string }]>(`
      SELECT COUNT(*) FILTER (WHERE status = 'NEW') AS pending,
             COUNT(*) FILTER (WHERE ${backlog}) AS breached
      FROM alerts WHERE deleted_at IS NULL`);
    return { pending: Number(row.pending), breached: Number(row.breached) };
  }

  async breaches(manager: EntityManager, window: StatisticsWindow): Promise<SlaCase[]> {
    const rows = await manager.query<{ id: string; due: Date; overdue: string }[]>(
      `SELECT id, received_at + ${limit} AS due,
              GREATEST(0, EXTRACT(EPOCH FROM ($2::timestamptz - received_at - ${limit})) / 60) AS overdue
       FROM alerts WHERE deleted_at IS NULL AND ${backlog}
         AND received_at BETWEEN $1 AND $2`,
      [window.start, window.end],
    );
    return rows.map((row) => ({
      kind: 'CONFIRM',
      alertId: row.id,
      dueAt: row.due.toISOString(),
      overdueMinutes: rounded(row.overdue)!,
    }));
  }

  async responseMetrics(manager: EntityManager, window: StatisticsWindow) {
    const [row] = await manager.query<
      [
        {
          average: string | null;
          eligible: string;
          breached: string;
          handled: string;
          dismissed: string;
        },
      ]
    >(
      `WITH samples AS (
        SELECT *, received_at + ${limit} AS deadline,
               handled_at BETWEEN received_at AND $2 AS complete
        FROM alerts WHERE deleted_at IS NULL AND received_at BETWEEN $1 AND $2
      ), evaluated AS (
        SELECT *, (complete OR (status = 'NEW' AND $2 > deadline)) AS eligible
        FROM samples
      )
      SELECT AVG(EXTRACT(EPOCH FROM (handled_at - received_at)) / 60)
               FILTER (WHERE status = 'CONFIRMED' AND complete) AS average,
             COUNT(*) FILTER (WHERE eligible) AS eligible,
             COUNT(*) FILTER (WHERE eligible AND
               (confirm_sla_breached_at IS NOT NULL OR COALESCE(handled_at, $2) > deadline)) AS breached,
             COUNT(*) FILTER (WHERE status IN ('CONFIRMED', 'DISMISSED', 'MERGED') AND complete) AS handled,
             COUNT(*) FILTER (WHERE status = 'DISMISSED' AND complete) AS dismissed
      FROM evaluated`,
      [window.start, window.end],
    );
    return {
      average: rounded(row.average),
      eligible: Number(row.eligible),
      breached: Number(row.breached),
      handled: Number(row.handled),
      dismissed: Number(row.dismissed),
    };
  }
}

@Module({ providers: [AlertStatisticsReadService], exports: [AlertStatisticsReadService] })
export class AlertStatisticsReadModule {}
