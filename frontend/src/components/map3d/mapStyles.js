/**
 * MapLibre Vector and Raster Tile Styles for 3D WebGL Spatial Cartography.
 * 
 * Free, keyless OpenFreeMap vector styles:
 * - dark: https://tiles.openfreemap.org/styles/dark
 * - fiord: https://tiles.openfreemap.org/styles/fiord
 * - positron: https://tiles.openfreemap.org/styles/positron
 * - liberty: https://tiles.openfreemap.org/styles/liberty
 * 
 * Zero-network-failure CartoDB raster fallback styles (MapLibre v8 specification).
 */

export const OPEN_FREE_MAP_STYLES = {
  dark: 'https://tiles.openfreemap.org/styles/dark',
  fiord: 'https://tiles.openfreemap.org/styles/fiord',
  positron: 'https://tiles.openfreemap.org/styles/positron',
  liberty: 'https://tiles.openfreemap.org/styles/liberty',
};

// Zero-token, 100% reliable CartoDB Dark Matter raster fallback style
export const CARTO_DARK_RASTER_STYLE = {
  version: 8,
  name: 'CartoDB Dark Matter Raster Fallback',
  sources: {
    'carto-raster': {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png',
        'https://b.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png',
        'https://c.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png',
        'https://d.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    },
  },
  layers: [
    {
      id: 'carto-raster-layer',
      type: 'raster',
      source: 'carto-raster',
      minzoom: 0,
      maxzoom: 20,
    },
  ],
};

// Zero-token, 100% reliable CartoDB Positron raster fallback style
export const CARTO_LIGHT_RASTER_STYLE = {
  version: 8,
  name: 'CartoDB Positron Raster Fallback',
  sources: {
    'carto-raster': {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}.png',
        'https://b.basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}.png',
        'https://c.basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}.png',
        'https://d.basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    },
  },
  layers: [
    {
      id: 'carto-raster-layer',
      type: 'raster',
      source: 'carto-raster',
      minzoom: 0,
      maxzoom: 20,
    },
  ],
};

export const STYLE_PRESETS = [
  { id: 'dark-3d', label: 'Dark 3D', isDark: true, url: OPEN_FREE_MAP_STYLES.dark },
  { id: 'fiord-3d', label: 'Fiord 3D', isDark: true, url: OPEN_FREE_MAP_STYLES.fiord },
  { id: 'positron-clean', label: 'Positron', isDark: false, url: OPEN_FREE_MAP_STYLES.positron },
  { id: 'liberty-3d', label: 'Liberty 3D', isDark: false, url: OPEN_FREE_MAP_STYLES.liberty },
  { id: 'raster-fallback', label: 'Raster Fallback', isDark: null, url: null },
];

/**
 * Resolves a vector style URL or fallback raster style object based on preset and active theme.
 * @param {string} preset - e.g. 'dark-3d', 'fiord-3d', 'positron-clean', 'liberty-3d', 'raster-fallback'
 * @param {boolean} isDark - Dark mode state
 * @returns {string|Object} Vector style URL or MapLibre Style JSON object
 */
export const resolveMapStyle = (preset, isDark) => {
  if (preset === 'dark-3d') return OPEN_FREE_MAP_STYLES.dark;
  if (preset === 'fiord-3d') return OPEN_FREE_MAP_STYLES.fiord;
  if (preset === 'positron-clean') return OPEN_FREE_MAP_STYLES.positron;
  if (preset === 'liberty-3d') return OPEN_FREE_MAP_STYLES.liberty;
  if (preset === 'raster-fallback') {
    return isDark ? CARTO_DARK_RASTER_STYLE : CARTO_LIGHT_RASTER_STYLE;
  }

  // Default theme-aware selection
  return isDark ? OPEN_FREE_MAP_STYLES.dark : OPEN_FREE_MAP_STYLES.positron;
};
