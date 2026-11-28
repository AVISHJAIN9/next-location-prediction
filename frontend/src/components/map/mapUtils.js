import React, { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';

export const DEFAULT_MAP_CENTER = [20.0, 0.0];
export const DEFAULT_WORLD_ZOOM = 2;
export const DEFAULT_ZOOM = 13;

export const CATEGORY_COLORS = {
  Home: '#10B981', // emerald
  Office: '#06B6D4', // cyan
  Cafe: '#F59E0B', // amber
  Gym: '#F43F5E', // rose
  'Metro Station': '#8B5CF6', // purple
  Restaurant: '#EC4899', // pink
  Park: '#14B8A6', // teal
  'Shopping Mall': '#FB923C', // orange
  University: '#6366F1', // indigo
  Hospital: '#0EA5E9', // sky
  Bookstore: '#84CC16', // lime
  Custom: '#71717A', // stone
  Default: '#10B981', // emerald
};

export const getCategoryColor = (category) => {
  return CATEGORY_COLORS[category] || CATEGORY_COLORS.Default;
};

export const MAP_TILES = {
  dark: {
    id: 'dark',
    name: 'Vector Dark',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
  },
  light: {
    id: 'light',
    name: 'Positron Light',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
  },
  satellite: {
    id: 'satellite',
    name: 'Satellite Topo',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community',
  },
};

export const getTileLayerUrl = (styleIdOrIsDark) => {
  if (typeof styleIdOrIsDark === 'string' && MAP_TILES[styleIdOrIsDark]) {
    return MAP_TILES[styleIdOrIsDark].url;
  }
  return styleIdOrIsDark
    ? MAP_TILES.dark.url
    : MAP_TILES.light.url;
};

export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

/**
 * Creates custom Glowing Beacon DivIcon markers for Leaflet.
 * Translucent outer halo ring + bright colored core dot keyed to venue category.
 */
export const createCategoryIcon = (
  category,
  { isHighlighted = false, isHovered = false, size = 26 } = {}
) => {
  const color = getCategoryColor(category);
  const ringMultiplier = isHighlighted ? 1.8 : isHovered ? 1.4 : 1.15;
  const ringSize = Math.round(size * ringMultiplier);
  const coreSize = isHighlighted ? size + 4 : isHovered ? size + 2 : size;

  const html = `
    <div style="
      width: ${ringSize}px;
      height: ${ringSize}px;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      cursor: pointer;
    ">
      <!-- Halo Aura Ring -->
      <div style="
        position: absolute;
        inset: 0;
        border-radius: 9999px;
        background-color: ${color};
        opacity: ${isHighlighted ? 0.45 : isHovered ? 0.35 : 0.18};
        transform: scale(${isHighlighted ? 1.1 : 1});
        transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        ${isHighlighted ? 'animation: ping 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;' : ''}
      "></div>

      <!-- Core Dot -->
      <div style="
        width: ${coreSize}px;
        height: ${coreSize}px;
        border-radius: 9999px;
        background: radial-gradient(circle at 35% 35%, #ffffff 0%, ${color} 65%, ${color} 100%);
        border: 2px solid #ffffff;
        box-shadow: 0 0 12px ${color}80, 0 4px 10px rgba(0, 0, 0, 0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        ${isHovered || isHighlighted ? 'transform: scale(1.15);' : ''}
      ">
        <div style="width: 5px; height: 5px; border-radius: 9999px; background-color: #ffffff; box-shadow: 0 0 4px #ffffff;"></div>
      </div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'custom-cat-beacon-pin',
    iconSize: [ringSize, ringSize],
    iconAnchor: [ringSize / 2, ringSize / 2],
    popupAnchor: [0, -ringSize / 2],
  });
};

/**
 * Animated dual expanding CSS radar pulse beacon for the active replay step
 * with a floating dark glass mini-label pill directly above the pin.
 */
export const createReplayActiveIcon = (category, placeName = '') => {
  const color = getCategoryColor(category);
  const truncatedName = placeName
    ? placeName.length > 22
      ? placeName.slice(0, 20) + '…'
      : placeName
    : '';

  const labelHtml = truncatedName
    ? `<div style="
        position: absolute;
        bottom: 46px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(9, 9, 11, 0.88);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        color: #FAFAFA;
        border: 1px solid rgba(255, 255, 255, 0.16);
        padding: 3px 8px;
        border-radius: 9999px;
        font-family: 'JetBrains Mono', monospace;
        font-size: 10px;
        font-weight: 600;
        white-space: nowrap;
        pointer-events: none;
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        gap: 4px;
        z-index: 1000;
      ">
        <span style="width: 6px; height: 6px; border-radius: 9999px; background: ${color};"></span>
        <span>${truncatedName}</span>
      </div>`
    : '';

  const html = `
    <div style="
      width: 44px;
      height: 44px;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
    ">
      ${labelHtml}

      <!-- Outer expanding pulse ring 1 -->
      <div style="
        position: absolute;
        inset: -6px;
        border-radius: 9999px;
        border: 2px solid ${color};
        opacity: 0.8;
        animation: ping 1.6s cubic-bezier(0, 0, 0.2, 1) infinite;
      "></div>

      <!-- Outer expanding pulse ring 2 -->
      <div style="
        position: absolute;
        inset: 2px;
        border-radius: 9999px;
        background-color: ${color};
        opacity: 0.4;
        animation: ping 1.2s cubic-bezier(0, 0, 0.2, 1) infinite;
      "></div>

      <!-- Core jewel pin -->
      <div style="
        width: 22px;
        height: 22px;
        border-radius: 9999px;
        background: radial-gradient(circle at 30% 30%, #ffffff 0%, ${color} 70%, #000000 100%);
        border: 3px solid #ffffff;
        box-shadow: 0 0 20px ${color}, 0 6px 14px rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 2;
      ">
        <div style="width: 6px; height: 6px; border-radius: 9999px; background-color: #ffffff; box-shadow: 0 0 6px #ffffff;"></div>
      </div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'custom-active-replay-beacon',
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -22],
  });
};

/**
 * Radar glowing pulse marker for live WebSocket GPS / Walk position
 */
export const createLiveMarkerIcon = () => {
  const html = `
    <div style="
      width: 48px;
      height: 48px;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
    ">
      <!-- Outer expanding cyan sonar ring -->
      <div style="
        position: absolute;
        inset: 0;
        border-radius: 9999px;
        border: 2px solid #06B6D4;
        opacity: 0.9;
        animation: ping 1.4s cubic-bezier(0, 0, 0.2, 1) infinite;
      "></div>

      <!-- Middle soft cyan glow -->
      <div style="
        position: absolute;
        inset: 8px;
        border-radius: 9999px;
        background-color: #06B6D4;
        opacity: 0.35;
        animation: ping 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;
      "></div>

      <!-- Core live GPS beacon dot -->
      <div style="
        width: 20px;
        height: 20px;
        border-radius: 9999px;
        background: radial-gradient(circle at 30% 30%, #ffffff 0%, #06B6D4 70%, #0891B2 100%);
        border: 2.5px solid #ffffff;
        box-shadow: 0 0 16px #06B6D4, 0 4px 8px rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 2;
      ">
        <div style="width: 5px; height: 5px; border-radius: 9999px; background-color: #ffffff;"></div>
      </div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'custom-live-radar-beacon',
    iconSize: [48, 48],
    iconAnchor: [24, 24],
    popupAnchor: [0, -24],
  });
};

/**
 * Micro glowing cyan breadcrumb dot for live stream GPS trails
 */
export const createBreadcrumbIcon = () => {
  const html = `
    <div style="
      width: 10px;
      height: 10px;
      border-radius: 9999px;
      background-color: #06B6D4;
      border: 1.5px solid #ffffff;
      box-shadow: 0 0 8px #06B6D4;
    "></div>
  `;

  return L.divIcon({
    html,
    className: 'custom-live-breadcrumb',
    iconSize: [10, 10],
    iconAnchor: [5, 5],
  });
};

/**
 * FitBoundsController Component
 * Automatically adjusts map viewport when points change
 */
export const FitBoundsController = ({ points = [], trigger = null }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;

    if (points && points.length > 0) {
      const validPoints = points.filter(
        (p) => p && typeof p[0] === 'number' && typeof p[1] === 'number'
      );

      if (validPoints.length === 1) {
        map.setView(validPoints[0], 14, { animate: true });
      } else if (validPoints.length > 1) {
        const bounds = L.latLngBounds(validPoints);
        map.fitBounds(bounds, { padding: [60, 60], maxZoom: 15, animate: true });
      }
    } else {
      map.setView(DEFAULT_MAP_CENTER, DEFAULT_WORLD_ZOOM, { animate: true });
    }
  }, [map, trigger, points.length]);

  return null;
};
