/**
 * Pure Client-Side Mobility Intelligence & Behavioral Analytics Engine.
 * Computes:
 * - 7x24 Circadian Activity Matrix
 * - Origin -> Destination Transition Graph & Transition Probabilities
 * - Normalized Shannon Entropy & Predictability Index (0-100%)
 * - Radius of Gyration (km) via Spatial Centroid Haversine
 * - Exploration Ratio % & Peak Mobility Window
 * - Consecutive Day Streaks & Archetype Classification
 */

export const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function haversineKm(lat1, lon1, lat2, lon2) {
  if (
    lat1 === undefined ||
    lon1 === undefined ||
    lat2 === undefined ||
    lon2 === undefined
  ) {
    return 0;
  }
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Parses raw check-in array and computes comprehensive Mobility DNA.
 */
export function analyzeMobilityData(checkins = []) {
  if (!checkins || checkins.length === 0) {
    return createColdStartAnalytics();
  }

  // 1. Chronological Sorting
  const sorted = [...checkins].sort((a, b) => {
    const tA = new Date(a.created_at || a.timestamp || 0).getTime();
    const tB = new Date(b.created_at || b.timestamp || 0).getTime();
    return tA - tB;
  });

  const totalCheckins = sorted.length;
  const placeCounts = new Map();
  const categoryCounts = new Map();

  let sumLat = 0;
  let sumLon = 0;

  // 2. 7x24 Circadian Matrix Initialization (Mon=0..Sun=6, Hours=0..23)
  const circadianMatrix = Array.from({ length: 7 }, (_, d) =>
    Array.from({ length: 24 }, (_, h) => ({
      dayIndex: d,
      dayLabel: DAY_LABELS[d],
      hour: h,
      hourLabel: `${String(h).padStart(2, '0')}:00`,
      count: 0,
      categoryCounts: {},
      topCategory: null,
      topCategoryCount: 0,
      placeCounts: {},
      dominantPlace: null,
    }))
  );

  // Hourly curve buffers: weekday vs weekend
  const weekdayHourly = Array(24).fill(0);
  const weekendHourly = Array(24).fill(0);

  // Calendar dates set for streak calculation
  const calendarDates = new Set();

  sorted.forEach((c) => {
    const placeId = c.place_id || c.place?.id || c.id;
    const placeName = c.place_name || c.place?.name || c.name || 'Venue';
    const category = c.category || c.place?.category || 'Other';
    const lat = Number(c.lat !== undefined ? c.lat : c.place?.lat);
    const lon = Number(c.lon !== undefined ? c.lon : c.place?.lon);

    if (!isNaN(lat) && !isNaN(lon)) {
      sumLat += lat;
      sumLon += lon;
    }

    // Place & Category counters
    placeCounts.set(placeId, (placeCounts.get(placeId) || 0) + 1);
    categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1);

    // Timestamp parsing
    const date = new Date(c.created_at || c.timestamp);
    if (!isNaN(date.getTime())) {
      // JS: 0=Sun, 1=Mon, ..., 6=Sat -> Convert to Mon=0..Sun=6
      const jsDay = date.getDay();
      const monDay = (jsDay + 6) % 7;
      const hour = date.getHours();

      // Matrix update
      const cell = circadianMatrix[monDay][hour];
      cell.count += 1;
      cell.categoryCounts[category] = (cell.categoryCounts[category] || 0) + 1;
      if (cell.categoryCounts[category] > cell.topCategoryCount) {
        cell.topCategory = category;
        cell.topCategoryCount = cell.categoryCounts[category];
      }
      cell.placeCounts[placeName] = (cell.placeCounts[placeName] || 0) + 1;
      if (!cell.dominantPlace || cell.placeCounts[placeName] > (cell.placeCounts[cell.dominantPlace] || 0)) {
        cell.dominantPlace = placeName;
      }

      // Hourly curves
      if (monDay >= 5) {
        weekendHourly[hour] += 1;
      } else {
        weekdayHourly[hour] += 1;
      }

      calendarDates.add(date.toISOString().slice(0, 10));
    }
  });

  // Calculate maximum cell count for heatmap color intensity scaling
  let maxCellCount = 1;
  circadianMatrix.forEach((row) => {
    row.forEach((cell) => {
      if (cell.count > maxCellCount) maxCellCount = cell.count;
    });
  });

  // 3. Origin -> Destination Transitions (Within 24h Consecutive Pairs)
  const placeTransitions = new Map();
  const outgoingPlaceTotals = new Map();
  const categoryTransitions = new Map();
  const outgoingCategoryTotals = new Map();

  let totalTripDistance = 0;
  let validTripCount = 0;

  for (let i = 0; i < sorted.length - 1; i++) {
    const cur = sorted[i];
    const nxt = sorted[i + 1];

    const tCur = new Date(cur.created_at || cur.timestamp).getTime();
    const tNxt = new Date(nxt.created_at || nxt.timestamp).getTime();
    const diffHours = (tNxt - tCur) / 3600000;

    // Only count as an actual trip transition if within 24 hours
    if (diffHours >= 0 && diffHours <= 24) {
      const fromPlace = cur.place_name || cur.place?.name || `Place ${cur.place_id}`;
      const toPlace = nxt.place_name || nxt.place?.name || `Place ${nxt.place_id}`;
      const fromCat = cur.category || cur.place?.category || 'Other';
      const toCat = nxt.category || nxt.place?.category || 'Other';

      // Avoid self-loops if consecutive check-in is identical place
      if (fromPlace !== toPlace) {
        const placeKey = `${fromPlace}__${toPlace}`;
        placeTransitions.set(placeKey, (placeTransitions.get(placeKey) || 0) + 1);
        outgoingPlaceTotals.set(fromPlace, (outgoingPlaceTotals.get(fromPlace) || 0) + 1);
      }

      const catKey = `${fromCat}__${toCat}`;
      categoryTransitions.set(catKey, (categoryTransitions.get(catKey) || 0) + 1);
      outgoingCategoryTotals.set(fromCat, (outgoingCategoryTotals.get(fromCat) || 0) + 1);

      // Trip distance
      const lat1 = Number(cur.lat !== undefined ? cur.lat : cur.place?.lat);
      const lon1 = Number(cur.lon !== undefined ? cur.lon : cur.place?.lon);
      const lat2 = Number(nxt.lat !== undefined ? nxt.lat : nxt.place?.lat);
      const lon2 = Number(nxt.lon !== undefined ? nxt.lon : nxt.place?.lon);
      if (!isNaN(lat1) && !isNaN(lon1) && !isNaN(lat2) && !isNaN(lon2)) {
        const d = haversineKm(lat1, lon1, lat2, lon2);
        totalTripDistance += d;
        validTripCount += 1;
      }
    }
  }

  // Format Top Place Transitions
  const topPlaceFlows = Array.from(placeTransitions.entries())
    .map(([key, count]) => {
      const [from, to] = key.split('__');
      const totalFrom = outgoingPlaceTotals.get(from) || count;
      const probability = Math.round((count / totalFrom) * 100);
      return { from, to, count, probability };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  // Format Top Category Transitions
  const topCategoryFlows = Array.from(categoryTransitions.entries())
    .map(([key, count]) => {
      const [from, to] = key.split('__');
      const totalFrom = outgoingCategoryTotals.get(from) || count;
      const probability = Math.round((count / totalFrom) * 100);
      return { from, to, count, probability };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  // 4. Shannon Entropy & Predictability Index (0-100%)
  const uniquePlacesCount = placeCounts.size;
  let shannonEntropy = 0;
  placeCounts.forEach((count) => {
    const p = count / totalCheckins;
    if (p > 0) {
      shannonEntropy -= p * Math.log2(p);
    }
  });

  let predictabilityScore = 100;
  if (uniquePlacesCount > 1) {
    const maxEntropy = Math.log2(uniquePlacesCount);
    const normalizedEntropy = shannonEntropy / maxEntropy;
    predictabilityScore = Math.max(0, Math.min(100, Math.round(100 * (1 - normalizedEntropy))));
  }

  // 5. Spatial Centroid & Radius of Gyration (km)
  const centroidLat = sumLat / totalCheckins;
  const centroidLon = sumLon / totalCheckins;

  let sumSquaredDist = 0;
  sorted.forEach((c) => {
    const lat = Number(c.lat !== undefined ? c.lat : c.place?.lat);
    const lon = Number(c.lon !== undefined ? c.lon : c.place?.lon);
    if (!isNaN(lat) && !isNaN(lon)) {
      const dist = haversineKm(lat, lon, centroidLat, centroidLon);
      sumSquaredDist += dist * dist;
    }
  });
  const radiusOfGyrationKm = Number(Math.sqrt(sumSquaredDist / totalCheckins).toFixed(2));

  // 6. Exploration Ratio % (Visits to non-top-3 places)
  const sortedPlaceVisits = Array.from(placeCounts.values()).sort((a, b) => b - a);
  const top3Visits = sortedPlaceVisits.slice(0, 3).reduce((acc, v) => acc + v, 0);
  const explorationRatioPct =
    totalCheckins > 0 ? Math.round(((totalCheckins - top3Visits) / totalCheckins) * 100) : 0;

  // 7. Average Trip Distance (km)
  const avgTripDistanceKm =
    validTripCount > 0 ? Number((totalTripDistance / validTripCount).toFixed(2)) : 0;

  // 8. Longest Consecutive Days Streak
  const sortedDates = Array.from(calendarDates).sort();
  let longestStreakDays = sortedDates.length > 0 ? 1 : 0;
  let currentStreak = 1;

  for (let i = 0; i < sortedDates.length - 1; i++) {
    const d1 = new Date(sortedDates[i]);
    const d2 = new Date(sortedDates[i + 1]);
    const diffDays = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) {
      currentStreak += 1;
      if (currentStreak > longestStreakDays) longestStreakDays = currentStreak;
    } else {
      currentStreak = 1;
    }
  }

  // 9. Peak Mobility Window
  let maxWeekdayHour = 8;
  let maxWeekdayVisits = 0;
  weekdayHourly.forEach((cnt, h) => {
    if (cnt > maxWeekdayVisits) {
      maxWeekdayVisits = cnt;
      maxWeekdayHour = h;
    }
  });

  const peakStart = String(maxWeekdayHour).padStart(2, '0');
  const peakEnd = String((maxWeekdayHour + 2) % 24).padStart(2, '0');
  const peakMobilityWindow = `${peakStart}:00 – ${peakEnd}:00 · Weekdays`;

  // 10. Archetype Classification
  let archetypeSummary = 'Balanced Urban Mover';
  if (predictabilityScore >= 75 && explorationRatioPct < 25) {
    archetypeSummary = 'High-Routine Urban Commuter';
  } else if (explorationRatioPct >= 55) {
    archetypeSummary = 'Exploratory Weekend Nomad';
  } else if (radiusOfGyrationKm < 3.2) {
    archetypeSummary = 'Hyper-Local Neighborhood Anchor';
  } else if (radiusOfGyrationKm >= 7.5) {
    archetypeSummary = 'Cross-Metropolitan Rover';
  }

  // Hourly curve chart array
  const hourlyActivityData = Array.from({ length: 24 }, (_, h) => ({
    hour: `${String(h).padStart(2, '0')}:00`,
    weekday: weekdayHourly[h],
    weekend: weekendHourly[h],
  }));

  // Category Breakdown sorted by count
  const categoryBreakdown = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({
      category,
      count,
      pct: Math.round((count / totalCheckins) * 100),
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalCheckins,
    uniquePlacesCount,
    uniqueCategoriesCount: categoryCounts.size,
    predictabilityScore,
    shannonEntropy: Number(shannonEntropy.toFixed(2)),
    radiusOfGyrationKm,
    explorationRatioPct,
    avgTripDistanceKm,
    longestStreakDays,
    peakMobilityWindow,
    archetypeSummary,
    circadianMatrix,
    maxCellCount,
    topPlaceFlows,
    topCategoryFlows,
    hourlyActivityData,
    categoryBreakdown,
  };
}

/**
 * Empty / Cold-start fallback analytics object
 */
export function createColdStartAnalytics() {
  return {
    totalCheckins: 0,
    uniquePlacesCount: 0,
    uniqueCategoriesCount: 0,
    predictabilityScore: 0,
    shannonEntropy: 0,
    radiusOfGyrationKm: 0,
    explorationRatioPct: 0,
    avgTripDistanceKm: 0,
    longestStreakDays: 0,
    peakMobilityWindow: 'No Activity Recorded',
    archetypeSummary: 'Cold-Start Persona',
    circadianMatrix: Array.from({ length: 7 }, (_, d) =>
      Array.from({ length: 24 }, (_, h) => ({
        dayIndex: d,
        dayLabel: DAY_LABELS[d],
        hour: h,
        hourLabel: `${String(h).padStart(2, '0')}:00`,
        count: 0,
        categoryCounts: {},
        topCategory: null,
        topCategoryCount: 0,
        placeCounts: {},
        dominantPlace: null,
      }))
    ),
    maxCellCount: 1,
    topPlaceFlows: [],
    topCategoryFlows: [],
    hourlyActivityData: Array.from({ length: 24 }, (_, h) => ({
      hour: `${String(h).padStart(2, '0')}:00`,
      weekday: 0,
      weekend: 0,
    })),
    categoryBreakdown: [],
  };
}
