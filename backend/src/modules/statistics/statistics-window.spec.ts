import { StatisticsPeriod as P } from './dto/statistics-query.dto';
import { percentage, rounded, statisticsWindow } from './statistics-window';

describe('statistics Vietnam calendar windows', () => {
  const now = new Date('2026-12-31T18:00:00.000Z'); // Jan 1, 01:00 Vietnam
  it.each([
    [P.DAY, 1, '2027-01-01'],
    [P.WEEK, 7, '2026-12-26'],
    [P.MONTH, 30, '2026-12-03'],
  ] as const)('%s uses local midnight and includes empty calendar days', (period, days, first) => {
    const window = statisticsWindow(period, now);
    expect(window.dates).toHaveLength(days);
    expect(window.dates[0]).toBe(first);
    expect(window.dates.at(-1)).toBe('2027-01-01');
    expect(window.start.toISOString()).toBe(new Date(`${first}T00:00:00+07:00`).toISOString());
    expect(window.end).toBe(now);
  });
  it('keeps no samples distinct from a measured zero', () => {
    expect(percentage(0, 0)).toBeNull();
    expect(percentage(0, 5)).toBe(0);
    expect(percentage(1, 3)).toBe(33.33);
    expect(rounded(null)).toBeNull();
    expect(rounded('1.235')).toBe(1.24);
  });
});
