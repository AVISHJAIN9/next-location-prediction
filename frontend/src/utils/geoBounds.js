/**
 * frontend/src/utils/geoBounds.js
 * Utility to compute dynamic center, bounding box, adaptive zoom, and detected city
 * from user check-ins or coordinates.
 */

/**
 * Computes dynamic map center, zoom, bounds, and city name.
 * @param {Array<Object|Array>} points Check-in objects or coordinate pairs
 * @returns {Object} { center: [lat, lon], centerLngLat: [lon, lat], zoom: number, cityName: string, bounds, boundsLngLat }
 */
export function computeCenterAndZoom(points = []) {
  if (!points || !Array.isArray(points) || points.length === 0) {
    return {
      center: [20.0, 0.0],
      centerLngLat: [0.0, 20.0],
      zoom: 2,
      cityName: 'World',
      bounds: [
        [-60.0, -170.0],
        [70.0, 170.0],
      ],
      boundsLngLat: [
        [-170.0, -60.0],
        [170.0, 70.0],
      ],
    };
  }

  const validCoords = [];
  for (const pt of points) {
    if (!pt) continue;
    let lat = null;
    let lon = null;

    if (typeof pt.lat === 'number' && typeof (pt.lon ?? pt.lng) === 'number') {
      lat = pt.lat;
      lon = pt.lon ?? pt.lng;
    } else if (typeof pt.place_lat === 'number' && typeof (pt.place_lon ?? pt.place_lng) === 'number') {
      lat = pt.place_lat;
      lon = pt.place_lon ?? pt.place_lng;
    } else if (Array.isArray(pt) && pt.length >= 2) {
      const [a, b] = pt;
      if (a < 0 && b > 0) {
        lon = a;
        lat = b;
      } else if (a > 0 && b < 0) {
        lat = a;
        lon = b;
      } else if (a > 100 && b < 50) {
        lon = a;
        lat = b;
      } else if (a < 50 && b > 100) {
        lat = a;
        lon = b;
      } else {
        lat = a;
        lon = b;
      }
    }

    if (
      lat !== null &&
      lon !== null &&
      !isNaN(lat) &&
      !isNaN(lon) &&
      lat >= -90 &&
      lat <= 90 &&
      lon >= -180 &&
      lon <= 180
    ) {
      validCoords.push({ lat, lon });
    }
  }

  if (validCoords.length === 0) {
    return {
      center: [20.0, 0.0],
      centerLngLat: [0.0, 20.0],
      zoom: 2,
      cityName: 'World',
      bounds: [
        [-60.0, -170.0],
        [70.0, 170.0],
      ],
      boundsLngLat: [
        [-170.0, -60.0],
        [170.0, 70.0],
      ],
    };
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  let sumLat = 0;
  let sumLon = 0;

  for (const c of validCoords) {
    if (c.lat < minLat) minLat = c.lat;
    if (c.lat > maxLat) maxLat = c.lat;
    if (c.lon < minLon) minLon = c.lon;
    if (c.lon > maxLon) maxLon = c.lon;
    sumLat += c.lat;
    sumLon += c.lon;
  }

  const meanLat = sumLat / validCoords.length;
  const meanLon = sumLon / validCoords.length;

  let cityName = 'City';
  if (meanLat >= 38.0 && meanLat <= 43.0 && meanLon >= -77.0 && meanLon <= -71.0) {
    cityName = 'NYC';
  } else if (meanLat >= 33.0 && meanLat <= 38.0 && meanLon >= 137.0 && meanLon <= 143.0) {
    cityName = 'Tokyo';
  }

  const latDiff = maxLat - minLat;
  const lonDiff = maxLon - minLon;
  const maxSpan = Math.max(latDiff, lonDiff);

  let zoom = 12;
  if (maxSpan < 0.02) zoom = 14.5;
  else if (maxSpan < 0.05) zoom = 13.5;
  else if (maxSpan < 0.12) zoom = 12.5;
  else if (maxSpan < 0.25) zoom = 11.5;
  else if (maxSpan < 0.5) zoom = 10.5;
  else if (maxSpan < 1.0) zoom = 9.5;
  else if (maxSpan < 4.0) zoom = 7.5;
  else zoom = 5.0;

  return {
    center: [meanLat, meanLon],
    centerLngLat: [meanLon, meanLat],
    zoom,
    cityName,
    bounds: [
      [minLat, minLon],
      [maxLat, maxLon],
    ],
    boundsLngLat: [
      [minLon, minLat],
      [maxLon, maxLat],
    ],
  };
}
