import { PolygonLayer, ArcLayer, ScatterplotLayer, TextLayer, PathLayer } from '@deck.gl/layers';
import { TripsLayer } from '@deck.gl/geo-layers';

/**
 * Coordinate Normalization Utility
 * Ensures [lon, lat] format required by Deck.gl.
 * If incoming coordinates are [lat, lon] (common in Leaflet inputs where lat ~12.9 and lon ~77.5),
 * automatically inverts to [lon, lat].
 */
export const normalizeCoordinate = (coord) => {
  if (!Array.isArray(coord) || coord.length < 2) return [0, 0, 0];
  const [a, b] = coord;
  if (a > 0 && b < 0) {
    return [b, a, coord[2] || 0];
  }
  if (a < 50 && b > 100) {
    return [b, a, coord[2] || 0];
  }
  return [a, b, coord[2] || 0];
};

export const normalizePolygon = (polygon) => {
  if (!Array.isArray(polygon)) return [];
  // Handle nested rings
  if (Array.isArray(polygon[0]) && Array.isArray(polygon[0][0])) {
    return polygon[0].map(normalizeCoordinate);
  }
  return polygon.map(normalizeCoordinate);
};

/**
 * 1. 3D Extruded H3 Hexagonal Confidence Towers Layer
 * Extrudes H3 spatial confidence cells as physical towers rising from the urban spatial grid
 * with specular lighting, elevation rank, and probability-based height.
 */
export const createH3ExtrusionLayer = (
  heatmapCells = [],
  {
    layerId = 'h3-extrusion-layer',
    selectedH3 = null,
    hoveredH3 = null,
    onHover = null,
    onClick = null,
    elevationMultiplier = 1800,
  } = {}
) => {
  // Sort by weight descending to calculate elevation rank
  const sortedCells = [...(heatmapCells || [])].sort((a, b) => (b.weight || 0) - (a.weight || 0));
  const cellRankMap = new Map();
  sortedCells.forEach((c, idx) => {
    cellRankMap.set(c.h3_cell, idx + 1);
  });

  return new PolygonLayer({
    id: layerId,
    data: sortedCells,
    extruded: true,
    wireframe: false,
    filled: true,
    elevationScale: 1,
    getPolygon: (d) => normalizePolygon(d.polygon),
    getElevation: (d) => {
      const weight = typeof d.weight === 'number' ? d.weight : 0.1;
      return Math.max(40, weight * elevationMultiplier);
    },
    getFillColor: (d) => {
      const isSelected = selectedH3 && d.h3_cell === selectedH3;
      const isHovered = hoveredH3 && d.h3_cell === hoveredH3;
      const weight = d.weight || 0;

      if (isSelected) return [16, 185, 129, 245]; // High-glowing Emerald
      if (isHovered) return [6, 182, 212, 235]; // Signal Cyan

      if (weight >= 0.35) return [16, 185, 129, 190]; // Electric Emerald
      if (weight >= 0.18) return [245, 158, 11, 165]; // Warm Amber
      return [6, 182, 212, 130]; // Signal Cyan base
    },
    getLineColor: (d) => {
      const isSelected = selectedH3 && d.h3_cell === selectedH3;
      const isHovered = hoveredH3 && d.h3_cell === hoveredH3;
      if (isSelected) return [255, 255, 255, 255];
      if (isHovered) return [6, 182, 212, 255];
      return [16, 185, 129, 90];
    },
    lineWidthMinPixels: 1.5,
    pickable: true,
    autoHighlight: true,
    highlightColor: [6, 182, 212, 120],
    material: {
      ambient: 0.35,
      diffuse: 0.65,
      shininess: 38,
      specularColor: [255, 255, 255],
    },
    onHover: (info) => {
      if (onHover && info.object) {
        const rank = cellRankMap.get(info.object.h3_cell) || 1;
        onHover({
          ...info,
          object: {
            ...info.object,
            elevationRank: rank,
            totalRankedCells: sortedCells.length,
          },
        });
      } else if (onHover) {
        onHover(info);
      }
    },
    onClick,
    updateTriggers: {
      getFillColor: [selectedH3, hoveredH3],
      getLineColor: [selectedH3, hoveredH3],
    },
  });
};

/**
 * 2. 3D Prediction Flight Arc Layer
 * Renders parabolic 3D flight arcs from current/simulated anchor to Top-K predicted venues.
 * Configurable for single-model inference or side-by-side Model Duel (Cyan vs Emerald).
 */
export const createPredictionArcLayer = (
  origin,
  predictions = [],
  {
    layerId = 'prediction-arc-layer',
    sourceColor = [6, 182, 212, 230], // Default Signal Cyan
    targetColor = null, // Custom or auto
    selectedPlaceId = null,
    hoveredPlaceId = null,
    heightFactor = 0.45,
    onHover = null,
    onClick = null,
  } = {}
) => {
  if (!origin) return null;

  const validPredictions = (predictions || []).filter(
    (p) => (p.place_lat || p.lat) && (p.place_lon || p.lon)
  );

  const originLon = origin.lon !== undefined ? origin.lon : origin.lng || origin[1] || 0;
  const originLat = origin.lat !== undefined ? origin.lat : origin[0] || 0;

  return new ArcLayer({
    id: layerId,
    data: validPredictions,
    getSourcePosition: () => [originLon, originLat, 6],
    getTargetPosition: (d) => [
      d.place_lon !== undefined ? d.place_lon : d.lon,
      d.place_lat !== undefined ? d.place_lat : d.lat,
      8,
    ],
    getSourceColor: () => sourceColor,
    getTargetColor: (d) => {
      const placeId = d.place_id || d.id;
      if (placeId === selectedPlaceId) return [255, 255, 255, 255]; // Selected Highlight White
      if (placeId === hoveredPlaceId) return [245, 158, 11, 255]; // Hovered Amber

      if (targetColor) return targetColor;

      const alpha = Math.round(Math.max(120, (d.prob || 0.4) * 255));
      return [16, 185, 129, alpha]; // Electric Emerald
    },
    getWidth: (d) => {
      const placeId = d.place_id || d.id;
      if (placeId === selectedPlaceId) return 6;
      if (placeId === hoveredPlaceId) return 5;
      return Math.max(2.2, (d.prob || 0.2) * 5.8);
    },
    greatCircle: false,
    getHeight: heightFactor,
    getTilt: 0,
    pickable: true,
    onHover,
    onClick,
    updateTriggers: {
      getTargetColor: [selectedPlaceId, hoveredPlaceId, targetColor],
      getWidth: [selectedPlaceId, hoveredPlaceId],
    },
  });
};

/**
 * 3. Origin Anchor Beacon Layer (Real Location vs Simulated Teleport)
 */
export const createOriginBeaconLayer = (origin, { isSimulated = false } = {}) => {
  if (!origin) return [];

  const originLon = origin.lon !== undefined ? origin.lon : origin.lng || origin[1] || 0;
  const originLat = origin.lat !== undefined ? origin.lat : origin[0] || 0;

  const beaconData = [
    {
      coordinates: [originLon, originLat, 4],
      isSimulated,
      label: isSimulated ? 'SIMULATED ORIGIN' : 'CURRENT ANCHOR',
    },
  ];

  // Outer animated radar pulse halo
  const halo = new ScatterplotLayer({
    id: 'origin-beacon-halo',
    data: beaconData,
    getPosition: (d) => d.coordinates,
    getRadius: isSimulated ? 42 : 32,
    stroked: true,
    filled: true,
    getFillColor: isSimulated ? [245, 158, 11, 45] : [6, 182, 212, 45],
    getLineColor: isSimulated ? [245, 158, 11, 200] : [6, 182, 212, 200],
    lineWidthMinPixels: 2,
    pickable: false,
  });

  // Solid core center beacon
  const core = new ScatterplotLayer({
    id: 'origin-beacon-core',
    data: beaconData,
    getPosition: (d) => d.coordinates,
    getRadius: 8,
    radiusMinPixels: 5,
    radiusMaxPixels: 12,
    stroked: true,
    filled: true,
    getFillColor: isSimulated ? [245, 158, 11, 255] : [6, 182, 212, 255],
    getLineColor: [255, 255, 255, 255],
    lineWidthMinPixels: 2,
    pickable: true,
  });

  // Floating text label
  const label = new TextLayer({
    id: 'origin-beacon-label',
    data: beaconData,
    getPosition: (d) => [d.coordinates[0], d.coordinates[1], 16],
    getText: (d) => d.label,
    getSize: 10,
    getColor: isSimulated ? [245, 158, 11, 255] : [6, 182, 212, 255],
    getTextAnchor: 'middle',
    getAlignmentBaseline: 'bottom',
    pixelOffset: [0, -12],
    fontFamily: 'JetBrains Mono, monospace',
    fontWeight: '700',
    background: true,
    getBackgroundColor: [9, 9, 11, 220],
    backgroundPadding: [5, 2],
    pickable: false,
  });

  return [halo, core, label];
};

/**
 * 4. Ranked Destination Target Beacons (#1, #2, #3...) with 3D Badges
 */
export const createRankedTargetLayer = (
  predictions = [],
  { selectedPlaceId = null, hoveredPlaceId = null, onHover = null, onClick = null } = {}
) => {
  const validPredictions = (predictions || [])
    .filter((p) => (p.place_lat || p.lat) && (p.place_lon || p.lon))
    .map((p, index) => ({
      ...p,
      rank: index + 1,
      lon: p.place_lon !== undefined ? p.place_lon : p.lon,
      lat: p.place_lat !== undefined ? p.place_lat : p.lat,
    }));

  // Target radar rings
  const targetRings = new ScatterplotLayer({
    id: 'ranked-targets-ring',
    data: validPredictions,
    getPosition: (d) => [d.lon, d.lat, 4],
    getRadius: (d) => {
      const placeId = d.place_id || d.id;
      if (placeId === selectedPlaceId) return 36;
      if (placeId === hoveredPlaceId) return 30;
      return d.rank === 1 ? 26 : 18;
    },
    radiusMinPixels: 6,
    radiusMaxPixels: 45,
    stroked: true,
    filled: true,
    getFillColor: (d) => {
      const placeId = d.place_id || d.id;
      if (placeId === selectedPlaceId) return [16, 185, 129, 65];
      if (placeId === hoveredPlaceId) return [245, 158, 11, 65];
      return d.rank === 1 ? [16, 185, 129, 40] : [6, 182, 212, 30];
    },
    getLineColor: (d) => {
      const placeId = d.place_id || d.id;
      if (placeId === selectedPlaceId) return [16, 185, 129, 230];
      if (placeId === hoveredPlaceId) return [245, 158, 11, 230];
      return d.rank === 1 ? [16, 185, 129, 190] : [6, 182, 212, 120];
    },
    lineWidthMinPixels: 1.5,
    pickable: true,
    onHover,
    onClick,
    updateTriggers: {
      getRadius: [selectedPlaceId, hoveredPlaceId],
      getFillColor: [selectedPlaceId, hoveredPlaceId],
      getLineColor: [selectedPlaceId, hoveredPlaceId],
    },
  });

  // Solid Core Node
  const coreNodes = new ScatterplotLayer({
    id: 'ranked-targets-core',
    data: validPredictions,
    getPosition: (d) => [d.lon, d.lat, 6],
    getRadius: (d) => (d.rank === 1 ? 8 : 6),
    radiusMinPixels: 4,
    radiusMaxPixels: 12,
    stroked: true,
    filled: true,
    getFillColor: (d) => {
      const placeId = d.place_id || d.id;
      if (placeId === selectedPlaceId) return [16, 185, 129, 255];
      if (placeId === hoveredPlaceId) return [245, 158, 11, 255];
      return d.rank === 1 ? [16, 185, 129, 255] : [6, 182, 212, 230];
    },
    getLineColor: () => [255, 255, 255, 240],
    lineWidthMinPixels: 1.5,
    pickable: true,
    onHover,
    onClick,
    updateTriggers: {
      getFillColor: [selectedPlaceId, hoveredPlaceId],
    },
  });

  // Floating Rank Badges (#1, #2, #3)
  const rankBadges = new TextLayer({
    id: 'ranked-targets-badge',
    data: validPredictions,
    getPosition: (d) => [d.lon, d.lat, 18],
    getText: (d) => `#${d.rank} ${d.place_name || d.name || ''}`,
    getSize: 11,
    getColor: [255, 255, 255, 240],
    getTextAnchor: 'start',
    getAlignmentBaseline: 'center',
    pixelOffset: [12, -4],
    fontFamily: 'JetBrains Mono, monospace',
    fontWeight: '700',
    background: true,
    getBackgroundColor: (d) => {
      const placeId = d.place_id || d.id;
      if (placeId === selectedPlaceId) return [16, 185, 129, 220]; // Emerald
      if (placeId === hoveredPlaceId) return [245, 158, 11, 220]; // Amber
      return [9, 9, 11, 200];
    },
    backgroundPadding: [5, 2],
    pickable: true,
    onHover,
    onClick,
    updateTriggers: {
      getBackgroundColor: [selectedPlaceId, hoveredPlaceId],
    },
  });

  return [targetRings, coreNodes, rankBadges];
};

/**
 * 5. Trajectory Path Layer
 */
export const createTrajectoryPathLayer = (
  segments = [],
  { isLive = false, color = null, width = null } = {}
) => {
  const pathData = (segments || []).map((seg) => {
    let coords = [];
    if (Array.isArray(seg)) {
      coords = seg;
    } else if (seg && Array.isArray(seg.path)) {
      coords = seg.path;
    } else if (seg && Array.isArray(seg.coordinates)) {
      coords = seg.coordinates;
    }

    const elevatedPath = coords.map((pt) => {
      const [lon, lat] = normalizeCoordinate(pt);
      const elevation = (pt[2] || 0) + 8; // +8m elevation offset
      return [lon, lat, elevation];
    });

    return {
      ...seg,
      elevatedPath,
    };
  });

  return new PathLayer({
    id: 'trajectory-path-layer',
    data: pathData,
    getPath: (d) => d.elevatedPath,
    getColor: (d) => {
      if (color) return color;
      if (d.color) return d.color;
      return isLive ? [6, 182, 212, 240] : [16, 185, 129, 210];
    },
    getWidth: (d) => {
      if (width) return width;
      if (d.width) return d.width;
      return isLive ? 4.5 : 3.5;
    },
    widthMinPixels: 2.5,
    widthMaxPixels: 10,
    capRounded: true,
    jointRounded: true,
    billboard: false,
    pickable: true,
    autoHighlight: true,
    highlightColor: [6, 182, 212, 100],
  });
};

/**
 * 6. 3D GPU TripsLayer Neon Light-Trails Layer
 * Renders smooth 60fps glowing cyan/emerald neon light-trails with fading comet tails.
 */
export const createTripsCommuteLayer = ({
  trips = [],
  currentTime = 0,
  trailLength = 35,
  color = [6, 182, 212], // Cyan default
  width = 5,
} = {}) => {
  return new TripsLayer({
    id: 'trips-commute-layer',
    data: trips || [],
    getPath: (d) => d.path,
    getTimestamps: (d) => d.timestamps,
    getColor: (d) => d.color || color,
    opacity: 0.95,
    widthMinPixels: width,
    jointRounded: true,
    capRounded: true,
    trailLength,
    currentTime,
    shadowEnabled: false,
    updateTriggers: {
      currentTime: [currentTime],
    },
  });
};

/**
 * 7. Spatial Radar Scanner Layers (Scan Circle + Spider Connectors + Discovered Venues)
 */
export const createSpatialRadarLayers = ({
  center, // [lat, lon]
  places = [],
  onHover = null,
  onClick = null,
} = {}) => {
  if (!center || !center[0] || !center[1]) return [];

  const [lat, lon] = center;
  const centerCoords = [lon, lat, 6];

  // 1. Translucent Radar Scan Circle (1200m radius)
  const scanCircle = new ScatterplotLayer({
    id: 'radar-scan-circle',
    data: [{ coordinates: centerCoords }],
    getPosition: (d) => d.coordinates,
    getRadius: 1200,
    radiusScale: 1,
    radiusMinPixels: 40,
    stroked: true,
    filled: true,
    getFillColor: [6, 182, 212, 25],
    getLineColor: [6, 182, 212, 210],
    lineWidthMinPixels: 2,
    pickable: false,
  });

  // 2. Center Targeting Reticle Beacon
  const centerBeacon = new ScatterplotLayer({
    id: 'radar-scan-center-beacon',
    data: [{ coordinates: centerCoords }],
    getPosition: (d) => d.coordinates,
    getRadius: 10,
    radiusMinPixels: 6,
    stroked: true,
    filled: true,
    getFillColor: [245, 158, 11, 255], // Amber
    getLineColor: [255, 255, 255, 255],
    lineWidthMinPixels: 2,
    pickable: false,
  });

  // 3. Spider Connectors Radiating from Center to Discovered Venues
  const spiderData = (places || []).map((p) => ({
    place: p,
    path: [
      centerCoords,
      [p.lon !== undefined ? p.lon : p.place_lon, p.lat !== undefined ? p.lat : p.place_lat, 8],
    ],
  }));

  const spiderLines = new PathLayer({
    id: 'radar-spider-connectors',
    data: spiderData,
    getPath: (d) => d.path,
    getColor: [6, 182, 212, 160],
    getWidth: 1.5,
    widthMinPixels: 1.5,
    pickable: false,
  });

  // 4. Discovered Nearby Place Beacons
  const placeBeacons = new ScatterplotLayer({
    id: 'radar-discovered-places',
    data: places || [],
    getPosition: (d) => [
      d.lon !== undefined ? d.lon : d.place_lon,
      d.lat !== undefined ? d.lat : d.place_lat,
      8,
    ],
    getRadius: 7,
    radiusMinPixels: 5,
    radiusMaxPixels: 14,
    stroked: true,
    filled: true,
    getFillColor: [16, 185, 129, 240], // Emerald
    getLineColor: [255, 255, 255, 255],
    lineWidthMinPixels: 1.5,
    pickable: true,
    onHover,
    onClick,
  });

  // 5. Monospace Distance Labels
  const distanceLabels = new TextLayer({
    id: 'radar-place-labels',
    data: (places || []).slice(0, 15),
    getPosition: (d) => [
      d.lon !== undefined ? d.lon : d.place_lon,
      d.lat !== undefined ? d.lat : d.place_lat,
      14,
    ],
    getText: (d) => `${d.name || d.place_name || ''} (${(d.distance_km || 0).toFixed(2)}km)`,
    getSize: 10,
    getColor: [255, 255, 255, 240],
    getTextAnchor: 'start',
    getAlignmentBaseline: 'center',
    pixelOffset: [10, 0],
    fontFamily: 'JetBrains Mono, monospace',
    fontWeight: '600',
    background: true,
    getBackgroundColor: [9, 9, 11, 200],
    backgroundPadding: [4, 2],
    pickable: true,
    onHover,
    onClick,
  });

  return [scanCircle, spiderLines, centerBeacon, placeBeacons, distanceLabels];
};

/**
 * 8. Live WebSocket Radar Beacon & Breadcrumb Trail Layers
 */
export const createLiveStreamLayers = ({
  livePosition, // [lat, lon]
  breadcrumbs = [], // [[lat, lon], ...]
} = {}) => {
  const layers = [];

  // Breadcrumb Trail Path
  if (breadcrumbs && breadcrumbs.length > 1) {
    const elevatedBreadcrumbs = breadcrumbs.map((pt) => {
      const [lon, lat] = normalizeCoordinate(pt);
      return [lon, lat, 6];
    });

    layers.push(
      new PathLayer({
        id: 'live-stream-breadcrumbs',
        data: [{ path: elevatedBreadcrumbs }],
        getPath: (d) => d.path,
        getColor: [6, 182, 212, 220],
        getWidth: 3.5,
        widthMinPixels: 2.5,
        capRounded: true,
        jointRounded: true,
        pickable: false,
      })
    );
  }

  // Pulsing Live GPS Target Beacon
  if (livePosition && livePosition[0] && livePosition[1]) {
    const [lon, lat] = normalizeCoordinate(livePosition);
    const posCoords = [lon, lat, 8];

    const liveHalo = new ScatterplotLayer({
      id: 'live-target-halo',
      data: [{ coordinates: posCoords }],
      getPosition: (d) => d.coordinates,
      getRadius: 38,
      radiusScale: 1,
      stroked: true,
      filled: true,
      getFillColor: [6, 182, 212, 55],
      getLineColor: [6, 182, 212, 255],
      lineWidthMinPixels: 2,
      pickable: false,
    });

    const liveCore = new ScatterplotLayer({
      id: 'live-target-core',
      data: [{ coordinates: posCoords }],
      getPosition: (d) => d.coordinates,
      getRadius: 8,
      radiusMinPixels: 6,
      stroked: true,
      filled: true,
      getFillColor: [6, 182, 212, 255],
      getLineColor: [255, 255, 255, 255],
      lineWidthMinPixels: 2,
      pickable: false,
    });

    const liveLabel = new TextLayer({
      id: 'live-target-label',
      data: [{ coordinates: posCoords, text: 'LIVE GPS STREAM' }],
      getPosition: (d) => [d.coordinates[0], d.coordinates[1], 18],
      getText: (d) => d.text,
      getSize: 10,
      getColor: [6, 182, 212, 255],
      getTextAnchor: 'middle',
      getAlignmentBaseline: 'bottom',
      pixelOffset: [0, -12],
      fontFamily: 'JetBrains Mono, monospace',
      fontWeight: '700',
      background: true,
      getBackgroundColor: [9, 9, 11, 230],
      backgroundPadding: [5, 2],
      pickable: false,
    });

    layers.push(liveHalo, liveCore, liveLabel);
  }

  return layers;
};
