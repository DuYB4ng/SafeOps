import { generateIncidentCode } from './code-generator.util';

describe('generateIncidentCode', () => {
  const beforeMidnight = new Date('2026-12-03T16:59:59.999Z');
  const midnight = new Date('2026-12-03T17:00:00.000Z');

  it('uses the day in Vietnam and pads the sequence', () => {
    expect(generateIncidentCode(beforeMidnight, 42)).toBe('INC-20261203-0042');
    expect(generateIncidentCode(midnight, 1)).toBe('INC-20261204-0001');
    expect(generateIncidentCode(midnight, 9999)).toBe('INC-20261204-9999');
  });

  it.each([0, -1, 1.5, 10000])('rejects sequence %s', (sequence) => {
    expect(() => generateIncidentCode(midnight, sequence)).toThrow(RangeError);
  });
});
