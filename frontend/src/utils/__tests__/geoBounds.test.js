import { describe, it, expect } from 'vitest';
import { computeCenterAndZoom } from '../geoBounds';

describe('computeCenterAndZoom', () => {
  it('returns neutral world view for empty points array', () => {
    const res = computeCenterAndZoom([]);
    expect(res.cityName).toBe('World');
    expect(res.zoom).toBe(2);
    expect(res.center).toEqual([20.0, 0.0]);
    expect(res.centerLngLat).toEqual([0.0, 20.0]);
  });

  it('returns neutral world view for null or undefined input', () => {
    const resNull = computeCenterAndZoom(null);
    expect(resNull.cityName).toBe('World');
    expect(resNull.zoom).toBe(2);

    const resUndef = computeCenterAndZoom(undefined);
    expect(resUndef.cityName).toBe('World');
  });

  it('correctly detects NYC coordinates, centroid, bounds, and zoom', () => {
    const nycCheckins = [
      { lat: 40.758, lon: -73.9855, place: 'Times Square' },
      { lat: 40.7484, lon: -73.9857, place: 'Empire State Building' },
      { lat: 40.7829, lon: -73.9654, place: 'Central Park' },
    ];
    const res = computeCenterAndZoom(nycCheckins);
    expect(res.cityName).toBe('NYC');
    expect(res.center[0]).toBeGreaterThan(40.7);
    expect(res.center[0]).toBeLessThan(40.8);
    expect(res.center[1]).toBeGreaterThan(-74.05);
    expect(res.center[1]).toBeLessThan(-73.9);
    expect(res.zoom).toBeGreaterThanOrEqual(11);
    expect(res.bounds[0][0]).toBeLessThanOrEqual(res.bounds[1][0]);
    expect(res.bounds[0][1]).toBeLessThanOrEqual(res.bounds[1][1]);
  });

  it('correctly detects Tokyo coordinates, centroid, bounds, and zoom', () => {
    const tokyoCheckins = [
      { lat: 35.6586, lon: 139.7454, place: 'Tokyo Tower' },
      { lat: 35.6595, lon: 139.7004, place: 'Shibuya Crossing' },
      { lat: 35.6938, lon: 139.7034, place: 'Shinjuku' },
    ];
    const res = computeCenterAndZoom(tokyoCheckins);
    expect(res.cityName).toBe('Tokyo');
    expect(res.center[0]).toBeGreaterThan(35.6);
    expect(res.center[0]).toBeLessThan(35.75);
    expect(res.center[1]).toBeGreaterThan(139.65);
    expect(res.center[1]).toBeLessThan(139.8);
    expect(res.zoom).toBeGreaterThanOrEqual(11);
  });

  it('handles coordinate array pairs [lat, lon]', () => {
    const points = [
      [40.7128, -74.006],
      [40.7306, -73.9352],
    ];
    const res = computeCenterAndZoom(points);
    expect(res.cityName).toBe('NYC');
    expect(res.centerLngLat[0]).toBeLessThan(0); // lon negative
    expect(res.centerLngLat[1]).toBeGreaterThan(0); // lat positive
  });
});
