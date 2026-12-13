import { UnitType as T } from '../../common/enums';
import { rankUnitSuggestions } from './rank-unit-suggestions';

const unit = (id: string, type: T, latitude: number | null, longitude: number | null) => ({
  id,
  name: id,
  type,
  latitude,
  longitude,
});
describe('unit suggestions BR-11/BR-15', () => {
  it('prioritizes specialty order before proximity and retains unknown positions last within specialty', () => {
    const result = rankUnitSuggestions(
      [
        unit('near-medical', T.MEDICAL, 10, 106),
        unit('unknown-fire', T.FIRE_FIGHTING, null, null),
        unit('far-fire', T.FIRE_FIGHTING, 11, 106),
        unit('near-security', T.SECURITY, 10, 106),
      ],
      { latitude: 10, longitude: 106 },
      [T.FIRE_FIGHTING, T.SECURITY],
    );
    expect(result.map((item) => item.id)).toEqual([
      'far-fire',
      'unknown-fire',
      'near-security',
      'near-medical',
    ]);
    expect(result[1].distanceMeters).toBeNull();
    expect(result[3].recommended).toBe(false);
  });
  it('sorts equal distances deterministically, handles an empty specialty list and coordinate zero', () => {
    const result = rankUnitSuggestions(
      [unit('b', T.SECURITY, 0, 0), unit('a', T.SECURITY, 0, 0)],
      { latitude: 0, longitude: 0 },
      [],
    );
    expect(result.map((item) => item.id)).toEqual(['a', 'b']);
    expect(result[0].distanceMeters).toBe(0);
    expect(result.every((item) => !item.recommended)).toBe(true);
  });
  it('uses Haversine meters and orders a nearer unit first within the same specialty', () => {
    const result = rankUnitSuggestions(
      [unit('far', T.SECURITY, 0, 2), unit('near', T.SECURITY, 0, 1)],
      { latitude: 0, longitude: 0 },
      [T.SECURITY],
    );
    expect(result[0].id).toBe('near');
    expect(result[0].distanceMeters).toBeCloseTo(111194.9266, 3);
  });
});
