import { StatisticsPeriod } from './dto/statistics-query.dto';

const DAY_MS = 86_400_000;
const VN_OFFSET_MS = 7 * 3_600_000;

export interface StatisticsWindow {
  start: Date;
  end: Date;
  dates: string[];
}

export interface SlaCase {
  kind: 'CONFIRM' | 'DISPATCH';
  alertId?: string;
  incidentId?: string;
  dueAt: string;
  overdueMinutes: number;
}

export function statisticsWindow(period: StatisticsPeriod, now: Date): StatisticsWindow {
  const days = { day: 1, week: 7, month: 30 }[period];
  const today = Math.floor((now.getTime() + VN_OFFSET_MS) / DAY_MS) * DAY_MS;
  const first = today - (days - 1) * DAY_MS;
  return {
    start: new Date(first - VN_OFFSET_MS),
    end: now,
    dates: Array.from({ length: days }, (_, i) =>
      new Date(first + i * DAY_MS).toISOString().slice(0, 10),
    ),
  };
}

export function rounded(value: string | number | null): number | null {
  return value === null ? null : Math.round(Number(value) * 100) / 100;
}

export function percentage(part: number, total: number): number | null {
  return total === 0 ? null : rounded((100 * part) / total);
}
