import { boundingBox, haversineDistanceMeters } from './geo.util';

const campus = { latitude: 10.7625, longitude: 106.66 };

describe('haversineDistanceMeters', () => {
  it('returns zero for the same point and meters for nearby points', () => {
    expect(haversineDistanceMeters(campus, campus)).toBe(0);
    expect(haversineDistanceMeters(campus, { ...campus, latitude: 10.7635 })).toBeCloseTo(111.195);
  });

  it('uses the shorter path across the antimeridian and handles antipodes', () => {
    const origin = { latitude: 0, longitude: 179.999 };
    expect(haversineDistanceMeters(origin, { latitude: 0, longitude: -179.999 })).toBeCloseTo(
      222.39,
    );
    expect(haversineDistanceMeters(origin, { latitude: 0, longitude: -0.001 })).toBeCloseTo(
      20015086.796,
    );
  });
});

describe('boundingBox', () => {
  it('encloses the north and east edges of a local spherical search', () => {
    const box = boundingBox(campus, 100);
    expect(box.minLatitude).toBeLessThan(campus.latitude);
    expect(box.minLongitude).toBeLessThan(campus.longitude);
    expect(haversineDistanceMeters(campus, { ...campus, latitude: box.maxLatitude })).toBeCloseTo(
      100,
    );
    expect(haversineDistanceMeters(campus, { ...campus, longitude: box.maxLongitude })).toBeCloseTo(
      100,
    );
  });

  it('describes longitude ranges spanning the antimeridian', () => {
    const box = boundingBox({ latitude: 0, longitude: 179.999 }, 500);
    expect(box.minLongitude).toBeGreaterThan(179);
    expect(box.maxLongitude).toBeLessThan(-179);
  });

  it('includes every longitude when the search reaches either pole', () => {
    expect(boundingBox({ latitude: 89.999, longitude: 12 }, 500)).toMatchObject({
      maxLatitude: 90,
      minLongitude: -180,
      maxLongitude: 180,
    });
    expect(boundingBox({ latitude: -89.999, longitude: -12 }, 500)).toMatchObject({
      minLatitude: -90,
      minLongitude: -180,
      maxLongitude: 180,
    });
  });

  it('allows a zero radius and rejects invalid distances', () => {
    expect(boundingBox({ latitude: 10, longitude: 106 }, 0)).toEqual({
      minLatitude: 10,
      maxLatitude: 10,
      minLongitude: 106,
      maxLongitude: 106,
    });
    expect(() => boundingBox(campus, -1)).toThrow(RangeError);
    expect(() => boundingBox(campus, Infinity)).toThrow(RangeError);
  });
});
