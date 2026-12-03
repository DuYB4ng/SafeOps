const EARTH_RADIUS_METERS = 6_371_000;
const RADIANS_PER_DEGREE = Math.PI / 180;

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface BoundingBox {
  minLatitude: number;
  maxLatitude: number;
  /** If minLongitude exceeds maxLongitude, the range crosses the antimeridian. */
  minLongitude: number;
  maxLongitude: number;
}

export function haversineDistanceMeters(from: GeoPoint, to: GeoPoint): number {
  const fromLatitude = from.latitude * RADIANS_PER_DEGREE;
  const toLatitude = to.latitude * RADIANS_PER_DEGREE;
  const longitudeDelta = (to.longitude - from.longitude) * RADIANS_PER_DEGREE;
  const a =
    Math.sin((toLatitude - fromLatitude) / 2) ** 2 +
    Math.cos(fromLatitude) * Math.cos(toLatitude) * Math.sin(longitudeDelta / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(Math.min(1, a)));
}

function wrapLongitude(longitude: number): number {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

export function boundingBox(center: GeoPoint, radiusMeters: number): BoundingBox {
  if (!Number.isFinite(radiusMeters) || radiusMeters < 0) {
    throw new RangeError('Radius must be a finite, nonnegative distance in meters.');
  }
  const angularRadius = radiusMeters / EARTH_RADIUS_METERS;
  const latitudeDelta = angularRadius / RADIANS_PER_DEGREE;
  const minLatitude = Math.max(-90, center.latitude - latitudeDelta);
  const maxLatitude = Math.min(90, center.latitude + latitudeDelta);

  if (minLatitude === -90 || maxLatitude === 90) {
    return { minLatitude, maxLatitude, minLongitude: -180, maxLongitude: 180 };
  }

  const longitudeDelta =
    Math.asin(Math.sin(angularRadius) / Math.cos(center.latitude * RADIANS_PER_DEGREE)) /
    RADIANS_PER_DEGREE;
  return {
    minLatitude,
    maxLatitude,
    minLongitude: wrapLongitude(center.longitude - longitudeDelta),
    maxLongitude: wrapLongitude(center.longitude + longitudeDelta),
  };
}
