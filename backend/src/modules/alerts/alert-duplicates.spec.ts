import { AlertStatus } from '../../common/enums';
import { findNearbyAlertDuplicates } from './alert-duplicates';

const reference = {
  id: 'reference',
  incidentTypeId: 'fire',
  latitude: 0,
  longitude: 0,
  receivedAt: new Date('2026-12-11T12:00:00Z'),
};
const candidate = { ...reference, id: 'candidate', status: AlertStatus.NEW, deletedAt: null };

describe('findNearbyAlertDuplicates', () => {
  it('includes the time boundary and rejects candidates that only fit the bounding box', () => {
    const result = findNearbyAlertDuplicates(reference, [
      { ...candidate, receivedAt: new Date('2026-12-11T11:50:00Z'), latitude: 0.00089 },
      { ...candidate, id: 'old', receivedAt: new Date('2026-12-11T11:49:59Z') },
      { ...candidate, id: 'too-far', latitude: 0.0008, longitude: 0.0008 },
    ]);
    expect(result.map(({ id }) => id)).toEqual(['candidate']);
    expect(result[0].distanceMeters).toBeCloseTo(98.96, 1);
  });

  it('skips the reference, other types, closed alerts and soft-deleted records', () => {
    const result = findNearbyAlertDuplicates(reference, [
      { ...candidate, id: reference.id },
      { ...candidate, incidentTypeId: 'medical' },
      { ...candidate, status: AlertStatus.CONFIRMED },
      { ...candidate, deletedAt: reference.receivedAt },
    ]);
    expect(result).toEqual([]);
    expect(findNearbyAlertDuplicates({ ...reference, incidentTypeId: null }, [candidate])).toEqual(
      [],
    );
  });

  it('checks longitude across the antimeridian', () => {
    const result = findNearbyAlertDuplicates({ ...reference, longitude: 179.9999 }, [
      { ...candidate, longitude: -179.9999 },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].distanceMeters).toBeCloseTo(22.24, 1);
  });
});
