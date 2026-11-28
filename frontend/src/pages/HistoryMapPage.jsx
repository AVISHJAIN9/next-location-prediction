import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import SpatialMap3D from '../components/map3d/SpatialMap3D';
import {
  createTripsCommuteLayer,
  createTrajectoryPathLayer,
  createSpatialRadarLayers,
  createLiveStreamLayers,
  normalizeCoordinate,
} from '../components/map3d/deckLayers';
import { ScatterplotLayer, TextLayer } from '@deck.gl/layers';
import { getCategoryColor } from '../components/map/mapUtils';
import { computeCenterAndZoom } from '../utils/geoBounds';
import HistoryFilterBar from '../components/map/HistoryFilterBar';
import PlaceSearchInput from '../components/map/PlaceSearchInput';
import ManualCheckinModal from '../components/map/ManualCheckinModal';
import TrajectoryReplayBar from '../components/map/TrajectoryReplayBar';
import LiveLocationPanel from '../components/map/LiveLocationPanel';
import NearbyRadarCard from '../components/map/NearbyRadarCard';
import AnimatedNumber from '../components/common/AnimatedNumber';
import SkeletonLoader from '../components/common/SkeletonLoader';
import EmptyState from '../components/common/EmptyState';
import ErrorBanner from '../components/common/ErrorBanner';
import ErrorBoundary from '../components/common/ErrorBoundary';
import {
  MapPin,
  PlusCircle,
  Radio,
  Clock,
  Compass,
  Sparkles,
  Layers,
  ChevronRight,
  ChevronLeft,
  Crosshair,
  PanelRightClose,
  PanelRightOpen,
  Thermometer,
  CloudRain,
  ShieldCheck,
  ShieldAlert,
  Navigation,
  Globe,
  Radar,
  Download,
} from 'lucide-react';

export const HistoryMapPage = () => {
  const { user, consent } = useAuth();
  const { isDark } = useTheme();
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();
  const map3dRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rawHistory, setRawHistory] = useState([]);
  const [uniquePlacesCount, setUniquePlacesCount] = useState(0);

  // Filters state
  const [filters, setFilters] = useState({
    category: 'all',
    startDate: '',
    endDate: '',
    weekday: 'all',
    limit: 150,
  });

  // Replay slider state
  const [replayIndex, setReplayIndex] = useState(null); // null means show all
  const [showingAll, setShowingAll] = useState(true);
  const [followCam, setFollowCam] = useState(true);

  // Continuous animation clock for Deck.gl TripsLayer neon trails
  const [tripsTime, setTripsTime] = useState(0);

  // Hover pick tooltip state
  const [hoverInfo, setHoverInfo] = useState(null);
  const timelineItemRefs = useRef({});

  // Modals & Panels
  const [isCheckinModalOpen, setIsCheckinModalOpen] = useState(false);
  const [prefilledCheckinCoords, setPrefilledCheckinCoords] = useState(null);
  const [sideDrawerOpen, setSideDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState('timeline'); // 'timeline' | 'live'
  const [showFilterBar, setShowFilterBar] = useState(false);

  // Spatial Radar Scanner state
  const [radarActive, setRadarActive] = useState(false);
  const [radarCenter, setRadarCenter] = useState(null);
  const [radarPlaces, setRadarPlaces] = useState([]);
  const [radarLoading, setRadarLoading] = useState(false);

  // Live WebSocket state
  const [liveStreamActive, setLiveStreamActive] = useState(false);
  const [livePosition, setLivePosition] = useState(null);
  const [liveBreadcrumbs, setLiveBreadcrumbs] = useState([]);

  // Fetch history for current user with AbortController
  const fetchHistory = useCallback(async (signal) => {
    if (!user?.id) return;
    try {
      setLoading(true);
      setError(null);
      const res = await api.getHistory(
        user.id,
        {
          category: filters.category !== 'all' ? filters.category : undefined,
          start_date: filters.startDate || undefined,
          end_date: filters.endDate || undefined,
          limit: filters.limit,
        },
        { signal }
      );

      const items = res.checkins || res.check_ins || [];
      setRawHistory(items);
      const uniquePlaces = new Set(items.map((c) => c.place_id));
      setUniquePlacesCount(uniquePlaces.size);
      setReplayIndex(null);
      setShowingAll(true);
    } catch (err) {
      if (err.name !== 'AbortError' && !err.isAborted) {
        setError(err.message || 'Could not load location history.');
      }
    } finally {
      setLoading(false);
    }
  }, [user?.id, filters.category, filters.startDate, filters.endDate, filters.limit]);

  useEffect(() => {
    const controller = new AbortController();
    fetchHistory(controller.signal);
    return () => {
      controller.abort();
    };
  }, [fetchHistory]);

  const geoConfig = useMemo(() => computeCenterAndZoom(rawHistory), [rawHistory]);

  useEffect(() => {
    if (map3dRef.current && rawHistory && rawHistory.length > 0) {
      if (geoConfig.boundsLngLat) {
        map3dRef.current.fitBounds(geoConfig.boundsLngLat, { padding: 60, duration: 800 });
      }
    }
  }, [rawHistory, geoConfig]);

  // Support ?focus=<place_id> & lat/lon from Command Palette (Cmd+K)
  useEffect(() => {
    const focusPlaceId = searchParams.get('focus');
    const focusLat = searchParams.get('lat');
    const focusLon = searchParams.get('lon');

    if (focusLat && focusLon && map3dRef.current) {
      map3dRef.current.flyTo({
        lat: parseFloat(focusLat),
        lon: parseFloat(focusLon),
        zoom: 15.5,
        duration: 1000,
      });
    } else if (focusPlaceId && rawHistory.length > 0 && map3dRef.current) {
      const match = rawHistory.find((h) => String(h.place_id) === String(focusPlaceId));
      if (match) {
        map3dRef.current.flyTo({
          lat: match.lat,
          lon: match.lon,
          zoom: 15.5,
          duration: 1000,
        });
      }
    }
  }, [searchParams, rawHistory]);

  // Client-side weekday filtering and chronological ordering
  const chronologicallySortedVisits = useMemo(() => {
    let list = [...rawHistory];

    if (filters.weekday !== 'all') {
      const targetWd = Number(filters.weekday);
      list = list.filter((item) => {
        const d = new Date(item.timestamp);
        const backendWd = d.getDay() === 0 ? 6 : d.getDay() - 1;
        return backendWd === targetWd;
      });
    }

    return list.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  }, [rawHistory, filters.weekday]);

  // Visible visits based on replay slider
  const visibleVisits = useMemo(() => {
    if (showingAll || replayIndex === null) {
      return chronologicallySortedVisits;
    }
    return chronologicallySortedVisits.slice(0, replayIndex + 1);
  }, [chronologicallySortedVisits, showingAll, replayIndex]);

  // Active visit (under replay cursor)
  const activeReplayVisit = useMemo(() => {
    if (chronologicallySortedVisits.length === 0) return null;
    const idx = replayIndex !== null ? replayIndex : chronologicallySortedVisits.length - 1;
    return chronologicallySortedVisits[idx];
  }, [chronologicallySortedVisits, replayIndex]);

  // Smooth ~22fps clock for TripsLayer neon comet animation (throttled from 60fps to eliminate React render overhead)
  useEffect(() => {
    let animId;
    let lastTime = performance.now();
    let accumulated = 0;
    const maxT = Math.max(10, (chronologicallySortedVisits.length - 1) * 10);

    const step = (now) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      accumulated += dt;
      // Only commit state update if ~45ms elapsed (~22fps)
      if (accumulated >= 0.045) {
        setTripsTime((prev) => (prev + accumulated * 14) % maxT);
        accumulated = 0;
      }
      animId = requestAnimationFrame(step);
    };
    animId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animId);
  }, [chronologicallySortedVisits.length]);

  // Follow cam target tracking
  useEffect(() => {
    if (followCam && activeReplayVisit && map3dRef.current && replayIndex !== null) {
      map3dRef.current.flyTo({
        lat: activeReplayVisit.lat,
        lon: activeReplayVisit.lon,
        zoom: 14.8,
        duration: 500,
      });
    }
  }, [followCam, activeReplayVisit, replayIndex]);

  // Auto-scroll timeline to active visit during replay
  useEffect(() => {
    if (activeReplayVisit && drawerTab === 'timeline') {
      const el = timelineItemRefs.current[activeReplayVisit.id];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }, [activeReplayVisit, drawerTab]);

  // Build TripsLayer data for commute animation
  const tripsData = useMemo(() => {
    if (chronologicallySortedVisits.length < 2) return [];

    const path = [];
    const timestamps = [];

    chronologicallySortedVisits.forEach((v, idx) => {
      path.push([v.lon, v.lat, 6]);
      timestamps.push(idx * 10);
    });

    return [
      {
        path,
        timestamps,
        color: [6, 182, 212], // Signal Cyan
      },
    ];
  }, [chronologicallySortedVisits]);

  // Trajectory static path for visible visits
  const trajectorySegments = useMemo(() => {
    if (visibleVisits.length < 2) return [];
    return [visibleVisits.map((v) => [v.lon, v.lat, 5])];
  }, [visibleVisits]);

  // Handle map clicks (e.g. Spatial Radar Scanner)
  const handleMapClick = async (e) => {
    if (radarActive && e?.lat && e?.lng) {
      const coords = [e.lat, e.lng];
      setRadarCenter(coords);
      setRadarLoading(true);
      try {
        const res = await api.getNearbyPlaces({ lat: e.lat, lon: e.lng, k_ring: 2, limit: 25 });
        setRadarPlaces(res.places || []);
        addToast(
          `Spatial Radar found ${res.total_found || res.places?.length || 0} venues nearby`,
          'info'
        );
      } catch (err) {
        addToast(`Radar scan error: ${err.message}`, 'error');
      } finally {
        setRadarLoading(false);
      }
    }
  };

  const handleSelectPlaceFromSearch = (place) => {
    if (place && place.lat && place.lon && map3dRef.current) {
      map3dRef.current.flyTo({
        lat: place.lat,
        lon: place.lon,
        zoom: 15.5,
        duration: 1000,
      });
      addToast(`Focused camera on ${place.name}`, 'info');
    }
  };

  const handleResetFilters = () => {
    setFilters({
      category: 'all',
      startDate: '',
      endDate: '',
      weekday: 'all',
      limit: 150,
    });
  };

  const handleLivePosition = (data) => {
    setLivePosition(data);
    if (data && data.lat && data.lon) {
      setLiveBreadcrumbs((prev) => [...prev.slice(-40), [data.lat, data.lon]]);
      if (followCam && map3dRef.current) {
        map3dRef.current.flyTo({
          lat: data.lat,
          lon: data.lon,
          zoom: 15.2,
          duration: 500,
        });
      }
    }
  };

  const handleCheckinHere = (place) => {
    setPrefilledCheckinCoords([place.lat, place.lon]);
    setIsCheckinModalOpen(true);
  };

  // CSV Export handler
  const handleExportCsv = async (anonymize = false) => {
    if (!user?.id) return;
    try {
      const blob = await api.exportHistoryCsv(user.id, anonymize);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mobility-history-${user.id}${anonymize ? '-anonymized' : ''}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      addToast(`Exported history as ${anonymize ? 'anonymized ' : ''}CSV`, 'success');
    } catch (err) {
      addToast(`Export failed: ${err.message}`, 'error');
    }
  };

  // Assemble Deck.gl GPU Layers
  const layers = useMemo(() => {
    const list = [];

    // 1. Deck.gl TripsLayer 60fps Neon Light-Trails
    if (tripsData.length > 0) {
      const activeTime =
        replayIndex !== null && !showingAll ? replayIndex * 10 : tripsTime;
      const tripsLayer = createTripsCommuteLayer({
        trips: tripsData,
        currentTime: activeTime,
        trailLength: 35,
        color: [6, 182, 212], // Cyan
        width: 5,
      });
      list.push(tripsLayer);
    }

    // 2. Trajectory Route PathLayer (Elevated +6m)
    if (trajectorySegments.length > 0) {
      const pathLayer = createTrajectoryPathLayer(trajectorySegments, {
        color: [16, 185, 129, 140], // Translucent emerald
        width: 3.5,
      });
      list.push(pathLayer);
    }

    // 3. Historical Check-in Points (ScatterplotLayer)
    if (visibleVisits.length > 0) {
      const markerNodes = new ScatterplotLayer({
        id: 'history-markers-core',
        data: visibleVisits,
        getPosition: (d) => [d.lon, d.lat, 6],
        getRadius: (d) => (activeReplayVisit?.id === d.id ? 10 : 6),
        radiusMinPixels: 4,
        radiusMaxPixels: 14,
        stroked: true,
        filled: true,
        getFillColor: (d) => {
          if (activeReplayVisit?.id === d.id) return [245, 158, 11, 255]; // Active Amber
          const hex = getCategoryColor(d.category);
          // Simple hex to rgb
          const r = parseInt(hex.slice(1, 3), 16) || 16;
          const g = parseInt(hex.slice(3, 5), 16) || 185;
          const b = parseInt(hex.slice(5, 7), 16) || 129;
          return [r, g, b, 230];
        },
        getLineColor: () => [255, 255, 255, 240],
        lineWidthMinPixels: 1.5,
        pickable: true,
        onHover: (info) => setHoverInfo(info),
        onClick: (info) => {
          if (info.object && map3dRef.current) {
            map3dRef.current.flyTo({
              lat: info.object.lat,
              lon: info.object.lon,
              zoom: 15.5,
              duration: 800,
            });
          }
        },
      });

      // Active Replay Outer Radar Pulse Halo
      if (activeReplayVisit) {
        const activeHalo = new ScatterplotLayer({
          id: 'history-active-halo',
          data: [activeReplayVisit],
          getPosition: (d) => [d.lon, d.lat, 4],
          getRadius: 32,
          radiusScale: 1,
          stroked: true,
          filled: true,
          getFillColor: [245, 158, 11, 50],
          getLineColor: [245, 158, 11, 220],
          lineWidthMinPixels: 2,
          pickable: false,
        });
        list.push(activeHalo);
      }

      list.push(markerNodes);
    }

    // 4. Live WebSocket Stream Layers
    if (liveStreamActive || livePosition) {
      const liveLayers = createLiveStreamLayers({
        livePosition: livePosition ? [livePosition.lat, livePosition.lon] : null,
        breadcrumbs: liveBreadcrumbs,
      });
      list.push(...liveLayers);
    }

    // 5. Spatial Radar Scanner Layers
    if (radarActive && radarCenter) {
      const radarLayers = createSpatialRadarLayers({
        center: radarCenter,
        places: radarPlaces,
        onHover: (info) => setHoverInfo(info),
        onClick: (info) => {
          if (info.object) handleCheckinHere(info.object);
        },
      });
      list.push(...radarLayers);
    }

    return list;
  }, [
    tripsData,
    tripsTime,
    replayIndex,
    showingAll,
    trajectorySegments,
    visibleVisits,
    activeReplayVisit,
    liveStreamActive,
    livePosition,
    liveBreadcrumbs,
    radarActive,
    radarCenter,
    radarPlaces,
  ]);

  return (
    <div
      className={`relative w-full h-[calc(100vh-52px)] overflow-hidden bg-stone-900 select-none ${
        radarActive ? 'cursor-crosshair' : 'cursor-grab'
      }`}
    >
      {/* Top Floating Command Strip */}
      <div className="absolute top-4 left-4 z-[450] flex flex-wrap items-center gap-2 pointer-events-auto">
        {/* Place Autocomplete Search */}
        <div className="w-56 sm:w-64">
          <PlaceSearchInput
            onSelectPlace={handleSelectPlaceFromSearch}
            placeholder="Search venues..."
          />
        </div>

        {/* Spatial Radar Scanner Toggle Pill */}
        <button
          type="button"
          onClick={() => {
            const next = !radarActive;
            setRadarActive(next);
            if (!next) setRadarCenter(null);
            addToast(
              next
                ? 'Radar Scanner Active: Click anywhere to scan nearby venues'
                : 'Radar Scanner Closed',
              'info'
            );
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-2xl glass-hud border text-xs font-mono font-bold transition-all shadow-lg ${
            radarActive
              ? 'bg-cyan-500/25 border-cyan-500/60 text-cyan-300 shadow-hud-cyan animate-pulse'
              : 'border-black/[0.08] dark:border-white/[0.08] text-stone-300 hover:text-white'
          }`}
          title="Click anywhere on the 3D map to scan nearby venues via H3 index"
        >
          <Radar className={`w-3.5 h-3.5 ${radarActive ? 'animate-spin-slow text-cyan-400' : ''}`} />
          <span>{radarActive ? 'Scanning...' : 'Radar Scan'}</span>
        </button>

        {/* Filter Bar Toggle Pill */}
        <button
          type="button"
          onClick={() => setShowFilterBar((prev) => !prev)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-2xl glass-hud border text-xs font-mono font-bold transition-all shadow-lg ${
            showFilterBar
              ? 'bg-white/[0.12] text-white border-white/[0.2]'
              : 'border-black/[0.08] dark:border-white/[0.08] text-stone-300 hover:text-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-emerald-400" />
          <span>Filters</span>
          {filters.category !== 'all' && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          )}
        </button>

        {/* Manual Check-in Button */}
        <button
          type="button"
          onClick={() => {
            if (consent && !consent.consent_checkins) {
              addToast('Check-in blocked: Consent not granted in Privacy Vault', 'warning');
            }
            setPrefilledCheckinCoords(null);
            setIsCheckinModalOpen(true);
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl font-mono text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 shadow-hud-emerald backdrop-blur-xl transition-all"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Check-in</span>
        </button>

        {/* CSV Export Dropdown / Trigger */}
        <button
          type="button"
          onClick={() => handleExportCsv(false)}
          className="p-1.5 rounded-2xl glass-hud border border-white/[0.08] text-stone-400 hover:text-stone-100 hover:bg-white/[0.06] transition-colors"
          title="Export Raw Mobility History CSV"
        >
          <Download className="w-4 h-4" />
        </button>
      </div>

      {/* Floating Filter Options Bar */}
      <AnimatePresence>
        {showFilterBar && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute top-16 left-4 z-[450] pointer-events-auto max-w-xl"
          >
            <HistoryFilterBar
              filters={filters}
              onChangeFilters={setFilters}
              onResetFilters={handleResetFilters}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Right Intelligence Drawer Toggle Button */}
      <div className="absolute top-4 right-4 z-[450] flex items-center gap-1.5 p-1 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-xl pointer-events-auto">
        <button
          onClick={() => setSideDrawerOpen(!sideDrawerOpen)}
          className="p-1.5 rounded-xl text-stone-400 hover:text-stone-100 hover:bg-white/[0.05] transition-colors flex items-center gap-1.5 text-xs font-mono"
          title={sideDrawerOpen ? 'Collapse drawer' : 'Expand drawer'}
        >
          {sideDrawerOpen ? (
            <PanelRightClose className="w-4 h-4" />
          ) : (
            <>
              <PanelRightOpen className="w-4 h-4" />
              <span className="hidden sm:inline font-bold">Timeline</span>
            </>
          )}
        </button>
      </div>

      {/* Main 3D WebGL Map Engine with Deck.gl Overlay */}
      <div className="w-full h-full">
        {loading ? (
          <SkeletonLoader variant="map" className="w-full h-full" />
        ) : (
          <ErrorBoundary variant="widget" fallbackTitle="3D Trajectory Canvas Error">
            <SpatialMap3D
              ref={map3dRef}
              layers={layers}
              initialCenter={geoConfig.centerLngLat}
              initialZoom={geoConfig.zoom}
              bounds={geoConfig.boundsLngLat}
              initialPitch={48}
              initialBearing={-16}
              onMapClick={handleMapClick}
            >
              {/* Radar Scan Targeting Banner */}
              {radarActive && !radarCenter && (
                <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
                  <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 backdrop-blur-2xl shadow-2xl text-xs font-mono animate-pulse">
                    <Crosshair className="w-4 h-4 text-cyan-400" />
                    <span className="font-bold">
                      Click anywhere on map to scan venues within 1.5 km
                    </span>
                  </div>
                </div>
              )}

              {/* GPU Hover Pick Tooltip */}
              {hoverInfo?.object && hoverInfo.x && hoverInfo.y && (
                <div
                  className="absolute z-40 pointer-events-none transition-transform duration-75 ease-out"
                  style={{
                    left: hoverInfo.x,
                    top: hoverInfo.y,
                    transform: 'translate(-50%, -120%)',
                  }}
                >
                  <div className="glass-hud backdrop-blur-2xl rounded-xl border border-white/[0.12] p-2.5 shadow-2xl text-xs font-mono min-w-[180px] max-w-[260px]">
                    <div className="font-sans font-bold text-xs text-stone-100 truncate mb-1">
                      {hoverInfo.object.place_name || hoverInfo.object.name || 'Visited Venue'}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-stone-400 mb-1">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{
                          backgroundColor: getCategoryColor(hoverInfo.object.category),
                        }}
                      />
                      <span>{hoverInfo.object.category || 'Venue'}</span>
                      {hoverInfo.object.distance_km !== undefined && (
                        <span className="text-cyan-400">
                          · {hoverInfo.object.distance_km.toFixed(2)} km
                        </span>
                      )}
                    </div>
                    {hoverInfo.object.timestamp && (
                      <div className="text-[10px] text-stone-400 pt-1 border-t border-white/[0.06]">
                        {new Date(hoverInfo.object.timestamp).toLocaleString()}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </SpatialMap3D>
          </ErrorBoundary>
        )}
      </div>

      {/* Floating Spatial Radar Results Card */}
      <AnimatePresence>
        {radarActive && radarCenter && (
          <NearbyRadarCard
            center={radarCenter}
            places={radarPlaces}
            loading={radarLoading}
            onClose={() => setRadarCenter(null)}
            onSelectPlace={(p) => {
              if (map3dRef.current) {
                map3dRef.current.flyTo({ lat: p.lat, lon: p.lon, zoom: 15.5, duration: 800 });
              }
            }}
            onCheckinHere={handleCheckinHere}
          />
        )}
      </AnimatePresence>

      {/* Trajectory Replay Scrubber Bar with Activity Sparkline */}
      <div className="absolute bottom-4 left-4 right-4 sm:left-6 sm:right-auto z-[450] pointer-events-none">
        <div className="pointer-events-auto">
          <TrajectoryReplayBar
            checkins={chronologicallySortedVisits}
            currentIndex={replayIndex}
            onIndexChange={setReplayIndex}
            showingAll={showingAll}
            onShowAll={() => {
              setShowingAll(true);
              setReplayIndex(null);
            }}
            followCam={followCam}
            onToggleFollowCam={() => setFollowCam((prev) => !prev)}
          />
        </div>
      </div>

      {/* Floating Right Timeline & Live Radar Drawer */}
      <AnimatePresence>
        {sideDrawerOpen && (
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 30 }}
            transition={{ type: 'spring', damping: 25, stiffness: 220 }}
            className="absolute top-16 right-4 bottom-4 z-[450] w-84 sm:w-96 rounded-2xl glass-hud border border-white/[0.08] shadow-2xl flex flex-col overflow-hidden backdrop-blur-2xl pointer-events-auto"
          >
            {/* Drawer Tabs */}
            <div className="p-2 border-b border-white/[0.06] bg-stone-950/40 flex items-center gap-1 text-xs font-mono">
              <button
                onClick={() => setDrawerTab('timeline')}
                className={`flex-1 py-1.5 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 ${
                  drawerTab === 'timeline'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shadow-xs'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Timeline ({visibleVisits.length})</span>
              </button>

              <button
                onClick={() => setDrawerTab('live')}
                className={`flex-1 py-1.5 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 ${
                  drawerTab === 'live'
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-xs'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${liveStreamActive ? 'animate-pulse text-cyan-400' : ''}`} />
                <span>Live Radar</span>
              </button>
            </div>

            {/* Tab Contents */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2 pr-1 no-scrollbar">
              {drawerTab === 'timeline' ? (
                visibleVisits.length === 0 ? (
                  <EmptyState
                    icon={MapPin}
                    title="No Check-ins Found"
                    subtitle="Try widening your date/category filters or record a new check-in."
                  />
                ) : (
                  visibleVisits.map((item, idx) => {
                    const isActive = activeReplayVisit?.id === item.id;
                    const catColor = getCategoryColor(item.category);

                    return (
                      <div
                        key={item.id || idx}
                        ref={(el) => (timelineItemRefs.current[item.id] = el)}
                        onClick={() => {
                          setReplayIndex(idx);
                          setShowingAll(false);
                          if (map3dRef.current) {
                            map3dRef.current.flyTo({
                              lat: item.lat,
                              lon: item.lon,
                              zoom: 15,
                              duration: 800,
                            });
                          }
                        }}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                          isActive
                            ? 'bg-emerald-500/15 border-emerald-500/50 shadow-md'
                            : 'bg-white/[0.02] border-white/[0.04] hover:bg-white/[0.05]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: catColor }}
                            />
                            <span className="font-sans font-bold text-xs text-stone-100 truncate">
                              {item.place_name || item.name || 'Venue'}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-stone-500">
                            #{idx + 1}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[10px] font-mono text-stone-400">
                          <span>{item.category}</span>
                          <span>{new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                    );
                  })
                )
              ) : (
                <ErrorBoundary variant="widget" fallbackTitle="Live Radar Stream Error">
                  <LiveLocationPanel
                    userId={user?.id}
                    onLivePosition={handleLivePosition}
                    onStreamStatusChange={setLiveStreamActive}
                  />
                </ErrorBoundary>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Manual Check-in Modal */}
      <ManualCheckinModal
        isOpen={isCheckinModalOpen}
        onClose={() => setIsCheckinModalOpen(false)}
        initialCoords={prefilledCheckinCoords}
        onSuccess={() => {
          setIsCheckinModalOpen(false);
          fetchHistory();
          addToast('Check-in logged successfully!', 'success');
        }}
      />
    </div>
  );
};

export default HistoryMapPage;
