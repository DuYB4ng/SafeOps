import { AlertStatus } from '../../common/enums';
import { boundingBox, haversineDistanceMeters } from '../../common/utils/geo.util';
import type { Alert } from './entities/alert.entity';

type AlertLocation = Pick<Alert, 'id' | 'incidentTypeId' | 'latitude' | 'longitude' | 'receivedAt'>;
type CandidateAlert = AlertLocation & Pick<Alert, 'status' | 'deletedAt'>;

export const MAX_DUPLICATE_DISTANCE_METERS = 100;
export const MAX_DUPLICATE_TIME_DIFFERENCE_MS = 10 * 60 * 1000;

export function findNearbyAlertDuplicates(
  reference: AlertLocation,
  candidates: readonly CandidateAlert[],
) {
  if (!reference.incidentTypeId) return [];

  const box = boundingBox(reference, MAX_DUPLICATE_DISTANCE_METERS);
  const referenceTime = reference.receivedAt.getTime();
  return candidates.flatMap((candidate) => {
    if (
      candidate.id === reference.id ||
      candidate.status !== AlertStatus.NEW ||
      candidate.deletedAt ||
      candidate.incidentTypeId !== reference.incidentTypeId ||
      Math.abs(candidate.receivedAt.getTime() - referenceTime) > MAX_DUPLICATE_TIME_DIFFERENCE_MS ||
      candidate.latitude < box.minLatitude ||
      candidate.latitude > box.maxLatitude
    )
      return [];

    const inLongitudeRange =
      box.minLongitude <= box.maxLongitude
        ? candidate.longitude >= box.minLongitude && candidate.longitude <= box.maxLongitude
        : candidate.longitude >= box.minLongitude || candidate.longitude <= box.maxLongitude;
    if (!inLongitudeRange) return [];

    const distanceMeters = haversineDistanceMeters(reference, candidate);
    return distanceMeters <= MAX_DUPLICATE_DISTANCE_METERS
      ? [{ id: candidate.id, distanceMeters }]
      : [];
  });
}
