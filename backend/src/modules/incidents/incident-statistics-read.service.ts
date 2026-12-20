import { Injectable, Module } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { SLA_MINUTES } from '../sla/sla.constants';
import { rounded, type SlaCase, type StatisticsWindow } from '../statistics/statistics-window';

const limit = `(CASE priority ${Object.entries(SLA_MINUTES)
  .map(([priority, minutes]) => `WHEN '${priority}' THEN ${minutes.DISPATCH}`)
  .join(' ')} END) * INTERVAL '1 minute'`;
const backlog = `status = 'CONFIRMED' AND first_dispatched_at IS NULL
                 AND dispatch_sla_breached_at IS NOT NULL`;
const open = "status NOT IN ('CLOSED', 'CANCELLED')";

@Injectable()
export class IncidentStatisticsReadService {
  async overview(manager: EntityManager) {
    const [row] = await manager.query<[{ active: string; critical: string; breached: string }]>(`
      SELECT COUNT(*) FILTER (WHERE ${open}) AS active,
             COUNT(*) FILTER (WHERE ${open} AND priority = 'CRITICAL') AS critical,
             COUNT(*) FILTER (WHERE ${backlog}) AS breached
      FROM incidents WHERE deleted_at IS NULL`);
    return {
      active: Number(row.active),
      critical: Number(row.critical),
      breached: Number(row.breached),
    };
  }

  byType(manager: EntityManager, window: StatisticsWindow) {
    return manager.query<{ typeId: string; typeCode: string; typeName: string; count: number }[]>(
      `SELECT t.id AS "typeId", t.code AS "typeCode", t.name AS "typeName", COUNT(*)::int AS count
       FROM incidents i JOIN incident_types t ON t.id = i.incident_type_id
       WHERE i.deleted_at IS NULL AND i.created_at BETWEEN $1 AND $2
       GROUP BY t.id, t.code, t.name ORDER BY count DESC, t.code ASC, t.id ASC`,
      [window.start, window.end],
    );
  }

  timeline(manager: EntityManager, window: StatisticsWindow) {
    return manager.query<{ date: string; count: number }[]>(
      `SELECT TO_CHAR(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS date,
              COUNT(*)::int AS count
       FROM incidents WHERE deleted_at IS NULL AND created_at BETWEEN $1 AND $2
       GROUP BY date ORDER BY date`,
      [window.start, window.end],
    );
  }

  async breaches(manager: EntityManager, window: StatisticsWindow): Promise<SlaCase[]> {
    const rows = await manager.query<{ id: string; due: Date; overdue: string }[]>(
      `SELECT id, confirmed_at + ${limit} AS due,
              GREATEST(0, EXTRACT(EPOCH FROM ($2::timestamptz - confirmed_at - ${limit})) / 60) AS overdue
       FROM incidents WHERE deleted_at IS NULL AND ${backlog}
         AND confirmed_at BETWEEN $1 AND $2`,
      [window.start, window.end],
    );
    return rows.map((row) => ({
      kind: 'DISPATCH',
      incidentId: row.id,
      dueAt: row.due.toISOString(),
      overdueMinutes: rounded(row.overdue)!,
    }));
  }

  async responseMetrics(manager: EntityManager, window: StatisticsWindow) {
    const [row] = await manager.query<
      [
        {
          dispatch: string | null;
          onScene: string | null;
          resolution: string | null;
          eligible: string;
          breached: string;
        },
      ]
    >(
      `WITH samples AS (
        SELECT *, confirmed_at + ${limit} AS deadline,
               first_dispatched_at BETWEEN confirmed_at AND $2 AS complete
        FROM incidents WHERE deleted_at IS NULL AND status <> 'CANCELLED'
          AND confirmed_at BETWEEN $1 AND $2
      ), evaluated AS (
        SELECT *, (complete OR (status = 'CONFIRMED' AND first_dispatched_at IS NULL AND $2 > deadline)) AS eligible
        FROM samples
      )
      SELECT AVG(EXTRACT(EPOCH FROM (first_dispatched_at - confirmed_at)) / 60)
               FILTER (WHERE complete) AS dispatch,
             AVG(EXTRACT(EPOCH FROM (first_on_scene_at - first_dispatched_at)) / 60)
               FILTER (WHERE complete AND first_on_scene_at BETWEEN first_dispatched_at AND $2) AS "onScene",
             AVG(EXTRACT(EPOCH FROM (resolved_at - first_on_scene_at)) / 60)
               FILTER (WHERE complete AND first_on_scene_at BETWEEN first_dispatched_at AND $2
                       AND resolved_at BETWEEN first_on_scene_at AND $2) AS resolution,
             COUNT(*) FILTER (WHERE eligible) AS eligible,
             COUNT(*) FILTER (WHERE eligible AND
               (dispatch_sla_breached_at IS NOT NULL OR COALESCE(first_dispatched_at, $2) > deadline)) AS breached
      FROM evaluated`,
      [window.start, window.end],
    );
    return {
      dispatch: rounded(row.dispatch),
      onScene: rounded(row.onScene),
      resolution: rounded(row.resolution),
      eligible: Number(row.eligible),
      breached: Number(row.breached),
    };
  }
}

@Module({ providers: [IncidentStatisticsReadService], exports: [IncidentStatisticsReadService] })
export class IncidentStatisticsReadModule {}
