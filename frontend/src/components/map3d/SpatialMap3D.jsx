import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  useImperativeHandle,
  forwardRef,
} from 'react';
import { Map, LngLatBounds, setWorkerUrl } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { useTheme } from '../../context/ThemeContext';
import { resolveMapStyle, CARTO_DARK_RASTER_STYLE, CARTO_LIGHT_RASTER_STYLE } from './mapStyles';
import MapCameraHUD from './MapCameraHUD';
import { AlertTriangle, MonitorPlay } from 'lucide-react';

if (typeof window !== 'undefined' && setWorkerUrl && maplibreWorkerUrl) {
  try {
    setWorkerUrl(maplibreWorkerUrl);
  } catch (e) {}
}

const MapClass = Map;

// Default neutral coordinates for world view
const DEFAULT_CENTER = [0.0, 20.0];
const DEFAULT_ZOOM = 2;
const DEFAULT_PITCH = 0;
const DEFAULT_BEARING = 0;

// Neutral global bounds
const DEFAULT_BOUNDS = [
  [-170.0, -60.0],
  [170.0, 70.0],
];

/**
 * Checks for WebGL / WebGL2 context availability
 */
const checkWebGLSupport = () => {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') ||
          canvas.getContext('webgl') ||
          canvas.getContext('experimental-webgl'))
    );
  } catch (e) {
    return false;
  }
};

/**
 * Injects 3D Extruded Buildings into MapLibre Vector Tile Sources
 */
const inject3DBuildings = (mapInstance, isDarkMode) => {
  if (!mapInstance || !mapInstance.getStyle) return;

  try {
    const style = mapInstance.getStyle();
    if (!style || !style.sources) return;

    // Detect vector source containing OpenMapTiles building polygons
    const vectorSourceId = Object.keys(style.sources).find(
      (id) => style.sources[id].type === 'vector'
    );
    if (!vectorSourceId) return;

    // Remove existing layer if present (e.g. on style reload)
    if (mapInstance.getLayer('3d-buildings-extrusion')) {
      mapInstance.removeLayer('3d-buildings-extrusion');
    }

    // Identify first symbol label layer to insert 3D buildings beneath place labels
    const layers = style.layers || [];
    let labelLayerId = null;
    for (let i = 0; i < layers.length; i++) {
      if (
        layers[i].type === 'symbol' &&
        layers[i].layout &&
        (layers[i].layout['text-field'] || layers[i].layout['symbol-placement'])
      ) {
        labelLayerId = layers[i].id;
        break;
      }
    }

    mapInstance.addLayer(
      {
        id: '3d-buildings-extrusion',
        source: vectorSourceId,
        'source-layer': 'building',
        type: 'fill-extrusion',
        minzoom: 12.5,
        paint: {
          'fill-extrusion-color': isDarkMode ? '#18181B' : '#E4E4E7',
          'fill-extrusion-height': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.5,
            0,
            14.2,
            ['coalesce', ['get', 'render_height'], ['get', 'height'], 9],
          ],
          'fill-extrusion-base': [
            'coalesce',
            ['get', 'render_min_height'],
            ['get', 'min_height'],
            0,
          ],
          'fill-extrusion-opacity': 0.78,
          'fill-extrusion-vertical-gradient': true,
        },
      },
      labelLayerId
    );
  } catch (err) {
    console.warn('3D building extrusion not supported on active tile style:', err.message);
  }
};

export const SpatialMap3D = forwardRef(
  (
    {
      layers = [],
      stylePreset = null, // 'dark-3d' | 'fiord-3d' | 'positron-clean' | 'liberty-3d'
      initialCenter = DEFAULT_CENTER,
      initialZoom = DEFAULT_ZOOM,
      initialPitch = DEFAULT_PITCH,
      initialBearing = DEFAULT_BEARING,
      bounds = null,
      interactive = true,
      showHUD = true,
      className = '',
      children,
      onMapClick,
      onCameraChange,
    },
    ref
  ) => {
    const { isDark } = useTheme();
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const overlayRef = useRef(null);
    const orbitAnimationRef = useRef(null);
    const wasOrbitingBeforeDrag = useRef(false);

    const [hasWebGL, setHasWebGL] = useState(true);
    const [mapLoaded, setMapLoaded] = useState(false);
    const [selectedPreset, setSelectedPreset] = useState(
      stylePreset || (isDark ? 'dark-3d' : 'positron-clean')
    );
    const [isOrbiting, setIsOrbiting] = useState(false);
    const [cursorCoords, setCursorCoords] = useState(null);
    const [cameraState, setCameraState] = useState({
      lng: initialCenter[0],
      lat: initialCenter[1],
      zoom: initialZoom,
      pitch: initialPitch,
      bearing: initialBearing,
    });

    // Check WebGL availability on mount
    useEffect(() => {
      setHasWebGL(checkWebGLSupport());
    }, []);

    // Synchronize style preset on theme change if not explicitly overridden
    useEffect(() => {
      if (!stylePreset) {
        setSelectedPreset(isDark ? 'dark-3d' : 'positron-clean');
      }
    }, [isDark, stylePreset]);

    // Continuous 360° cinematic orbit loop
    const stopOrbit = useCallback(() => {
      setIsOrbiting(false);
      if (orbitAnimationRef.current) {
        cancelAnimationFrame(orbitAnimationRef.current);
        orbitAnimationRef.current = null;
      }
    }, []);

    const startOrbit = useCallback(() => {
      if (!mapRef.current) return;
      setIsOrbiting(true);

      const orbitStep = () => {
        if (!mapRef.current) return;
        const currentBearing = mapRef.current.getBearing();
        mapRef.current.setBearing((currentBearing + 0.12) % 360);
        orbitAnimationRef.current = requestAnimationFrame(orbitStep);
      };

      orbitAnimationRef.current = requestAnimationFrame(orbitStep);
    }, []);

    const toggleOrbit = useCallback(() => {
      if (isOrbiting) {
        stopOrbit();
      } else {
        startOrbit();
      }
    }, [isOrbiting, startOrbit, stopOrbit]);

    // Initialize MapLibre and Deck.gl Overlay
    useEffect(() => {
      if (!hasWebGL || !containerRef.current || mapRef.current) return;

      const initialStyle = resolveMapStyle(selectedPreset, isDark);

      const map = new MapClass({
        container: containerRef.current,
        style: initialStyle,
        center: initialCenter,
        zoom: initialZoom,
        pitch: initialPitch,
        bearing: initialBearing,
        maxPitch: 75,
        antialias: true,
        preserveDrawingBuffer: true, // Enables full-canvas PNG exports
        attributionControl: false,
        interactive,
      });

      mapRef.current = map;

      // Attach Deck.gl MapboxOverlay (interleaved: false for rock-solid layer stability)
      const overlay = new MapboxOverlay({
        interleaved: false,
        layers: layers || [],
      });
      overlayRef.current = overlay;
      map.addControl(overlay);

      // Map events
      map.on('style.load', () => {
        inject3DBuildings(map, isDark);
        if (overlayRef.current) {
          overlayRef.current.setProps({ layers: layers || [] });
        }
      });

      map.on('load', () => {
        setMapLoaded(true);
        inject3DBuildings(map, isDark);
      });

      // Graceful offline/network fallback for vector styles
      map.on('error', (e) => {
        if (e && e.error && e.error.message && e.error.message.includes('style')) {
          console.warn('Vector style error, switching to CartoDB raster fallback:', e.error);
          map.setStyle(isDark ? CARTO_DARK_RASTER_STYLE : CARTO_LIGHT_RASTER_STYLE);
        }
      });

      const updateTelemetry = () => {
        if (!map) return;
        const center = map.getCenter();
        const state = {
          lng: center.lng,
          lat: center.lat,
          zoom: map.getZoom(),
          pitch: map.getPitch(),
          bearing: map.getBearing(),
        };
        setCameraState(state);
        if (onCameraChange) onCameraChange(state);
      };

      map.on('move', updateTelemetry);
      map.on('rotate', updateTelemetry);
      map.on('pitch', updateTelemetry);

      // Track cursor coordinates
      map.on('mousemove', (e) => {
        if (e?.lngLat) {
          setCursorCoords({ lng: e.lngLat.lng, lat: e.lngLat.lat });
        }
      });

      if (onMapClick) {
        map.on('click', (e) => {
          onMapClick({
            lng: e.lngLat.lng,
            lat: e.lngLat.lat,
            point: e.point,
            originalEvent: e.originalEvent,
          });
        });
      }

      // Pause orbit on user interaction and resume seamlessly
      map.on('dragstart', () => {
        if (isOrbiting) {
          wasOrbitingBeforeDrag.current = true;
          stopOrbit();
        }
      });

      map.on('dragend', () => {
        if (wasOrbitingBeforeDrag.current) {
          wasOrbitingBeforeDrag.current = false;
          startOrbit();
        }
      });

      return () => {
        stopOrbit();
        if (overlayRef.current) {
          try {
            const overlay = overlayRef.current;
            const canvas = overlay.getCanvas && overlay.getCanvas();
            if (canvas) {
              const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
              gl?.getExtension('WEBGL_lose_context')?.loseContext();
            }
            if (mapRef.current) {
              mapRef.current.removeControl(overlay);
            }
            if (typeof overlay.finalize === 'function') {
              overlay.finalize();
            }
          } catch (e) {}
          overlayRef.current = null;
        }
        if (mapRef.current) {
          try {
            const map = mapRef.current;
            const canvas = map.getCanvas && map.getCanvas();
            if (canvas) {
              const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
              gl?.getExtension('WEBGL_lose_context')?.loseContext();
            }
            map.remove();
          } catch (e) {}
          mapRef.current = null;
        }
        if (containerRef.current) {
          containerRef.current.innerHTML = '';
        }
      };
    }, [hasWebGL]);

    // Handle dynamic Deck.gl layers update with zero map re-mount
    useEffect(() => {
      if (overlayRef.current) {
        overlayRef.current.setProps({ layers: layers || [] });
      }
    }, [layers]);

    // Handle dynamic style preset or dark mode change
    useEffect(() => {
      if (!mapRef.current || !mapLoaded) return;
      const targetStyle = resolveMapStyle(selectedPreset, isDark);
      try {
        mapRef.current.setStyle(targetStyle, { diff: false });
      } catch (err) {
        console.warn('Could not set map style:', err);
      }
    }, [selectedPreset, isDark, mapLoaded]);

    const takeScreenshot = useCallback(() => {
      if (!mapRef.current) return null;
      try {
        const mapCanvas = mapRef.current.getCanvas();
        const deckCanvas = containerRef.current?.querySelector('.deck-gl-canvas');

        if (!deckCanvas) {
          return mapCanvas.toDataURL('image/png');
        }

        // Composite MapLibre WebGL canvas + Deck.gl overlay canvas
        const offscreen = document.createElement('canvas');
        offscreen.width = mapCanvas.width;
        offscreen.height = mapCanvas.height;
        const ctx = offscreen.getContext('2d');
        ctx.drawImage(mapCanvas, 0, 0);
        ctx.drawImage(deckCanvas, 0, 0);
        return offscreen.toDataURL('image/png');
      } catch (err) {
        console.warn('Screenshot capture failed:', err);
        return null;
      }
    }, []);

    // Imperative Camera Controls Ref
    useImperativeHandle(
      ref,
      () => ({
        flyTo: ({
          lon,
          lat,
          zoom = 14,
          pitch = 52,
          bearing = -18,
          duration = 1600,
        }) => {
          if (!mapRef.current) return;
          mapRef.current.flyTo({
            center: [lon, lat],
            zoom,
            pitch,
            bearing,
            duration,
            essential: true,
          });
        },
        fitBounds: (coords, options = {}) => {
          if (!mapRef.current || !coords || coords.length === 0) return;
          try {
            let bounds = new LngLatBounds();
            if (
              coords.length === 2 &&
              Array.isArray(coords[0]) &&
              typeof coords[0][0] === 'number'
            ) {
              bounds = new LngLatBounds(coords[0], coords[1]);
            } else {
              coords.forEach((pt) => {
                const lng = pt.lon !== undefined ? pt.lon : pt.lng !== undefined ? pt.lng : pt[0];
                const lat = pt.lat !== undefined ? pt.lat : pt[1];
                if (typeof lng === 'number' && typeof lat === 'number') {
                  bounds.extend([lng, lat]);
                }
              });
            }
            mapRef.current.fitBounds(bounds, {
              padding: options.padding || 60,
              maxZoom: options.maxZoom || 16,
              duration: options.duration || 1200,
            });
          } catch (e) {
            console.warn('Could not fit map bounds:', e);
          }
        },
        resetNorth: () => {
          if (!mapRef.current) return;
          mapRef.current.easeTo({
            bearing: 0,
            pitch: mapRef.current.getPitch() > 0 ? mapRef.current.getPitch() : 0,
            duration: 800,
          });
        },
        toggle3D: () => {
          if (!mapRef.current) return;
          const currentPitch = mapRef.current.getPitch();
          const targetPitch = currentPitch > 15 ? 0 : 55;
          const targetBearing = currentPitch > 15 ? 0 : -18;
          mapRef.current.easeTo({
            pitch: targetPitch,
            bearing: targetBearing,
            duration: 1000,
          });
        },
        toggleOrbit,
        captureScreenshot: takeScreenshot,
        getMap: () => mapRef.current,
        getOverlay: () => overlayRef.current,
      }),
      [toggleOrbit, takeScreenshot]
    );

    // Camera HUD Event Handlers
    const handleResetNorth = () => {
      if (!mapRef.current) return;
      mapRef.current.easeTo({ bearing: 0, duration: 600 });
    };

    const handleToggle3D = () => {
      if (!mapRef.current) return;
      const isFlat = cameraState.pitch < 15;
      mapRef.current.easeTo({
        pitch: isFlat ? 55 : 0,
        bearing: isFlat ? -18 : 0,
        duration: 900,
      });
    };

    const handleZoomIn = () => {
      if (!mapRef.current) return;
      mapRef.current.zoomTo(mapRef.current.getZoom() + 1, { duration: 400 });
    };

    const handleZoomOut = () => {
      if (!mapRef.current) return;
      mapRef.current.zoomTo(mapRef.current.getZoom() - 1, { duration: 400 });
    };

    const handleFitBounds = () => {
      if (!mapRef.current) return;
      const targetBounds = bounds || DEFAULT_BOUNDS;
      if (bounds) {
        mapRef.current.fitBounds(targetBounds, {
          padding: 50,
          duration: 1000,
        });
      } else {
        mapRef.current.flyTo({
          center: initialCenter,
          zoom: initialZoom,
          pitch: initialPitch,
          bearing: initialBearing,
          duration: 1000,
        });
      }
    };

    const handleCaptureScreenshot = () => {
      if (!mapRef.current) return;
      try {
        const dataUrl = takeScreenshot();
        if (dataUrl) {
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = `geopulse-3d-map-${Date.now()}.png`;
          a.click();
        }
      } catch (err) {
        console.warn('Failed to download screenshot:', err);
      }
    };

    if (!hasWebGL) {
      return (
        <div
          className={`relative w-full h-full flex flex-col items-center justify-center bg-stone-900 border border-white/[0.08] p-8 text-center ${className}`}
        >
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h3 className="font-display font-bold text-lg text-stone-100 mb-2">
            WebGL2 GPU Acceleration Disabled
          </h3>
          <p className="font-mono text-xs text-stone-400 max-w-md mb-6 leading-relaxed">
            Your browser or headless environment has hardware WebGL acceleration disabled. 3D extruded
            buildings and Deck.gl GPU compute require WebGL.
          </p>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-stone-800 border border-white/[0.06] text-stone-300 text-xs font-mono">
            <MonitorPlay className="w-4 h-4 text-cyan-400" />
            <span>Enable &quot;Hardware Acceleration&quot; in Browser Settings</span>
          </div>
        </div>
      );
    }

    return (
      <div className={`relative w-full h-full overflow-hidden select-none ${className}`}>
        {/* MapLibre WebGL Canvas Container */}
        <div ref={containerRef} className="absolute inset-0 w-full h-full" />

        {/* Children Floating HUDs / Panels */}
        {children}

        {/* 3D Camera Controls & Coordinates HUD */}
        {showHUD && (
          <MapCameraHUD
            cameraState={cameraState}
            cursorCoords={cursorCoords}
            is3D={cameraState.pitch > 15}
            isOrbiting={isOrbiting}
            onToggle3D={handleToggle3D}
            onToggleOrbit={toggleOrbit}
            onResetNorth={handleResetNorth}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onFitBounds={handleFitBounds}
            onCaptureScreenshot={handleCaptureScreenshot}
            selectedPreset={selectedPreset}
            onSelectPreset={setSelectedPreset}
          />
        )}
      </div>
    );
  }
);

SpatialMap3D.displayName = 'SpatialMap3D';

export default SpatialMap3D;
