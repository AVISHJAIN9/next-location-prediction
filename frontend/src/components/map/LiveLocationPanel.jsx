import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Radio,
  Activity,
  Play,
  Square,
  Compass,
  MapPin,
  Sparkles,
  Wifi,
  WifiOff,
  Navigation,
  Send,
  Layers,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useLocationStream } from '../../context/WebSocketContext';
import api from '../../services/api';
import { getCategoryColor } from './mapUtils';

export const LiveLocationPanel = ({
  userId,
  isActive: propIsActive,
  onToggleActive,
  onLivePositionReceived,
  onLivePosition,
  onStreamStatusChange,
}) => {
  const { addToast } = useToast();
  const {
    status: connectionStatus,
    latestPosition,
    recentEvents,
    isSimulatingWalk,
    sendLocationUpdate,
    startWalkSimulation,
    stopWalkSimulation,
    reconnect,
  } = useLocationStream();

  const [top3Predictions, setTop3Predictions] = useState([]);
  const [predictingNext, setPredictingNext] = useState(false);

  const lastPredictionTimeRef = useRef(0);
  const activePredAbortControllerRef = useRef(null);

  // Notify parent of stream status changes
  useEffect(() => {
    const isConn = connectionStatus === 'connected';
    if (onStreamStatusChange) onStreamStatusChange(isConn);
    if (onToggleActive && propIsActive !== undefined && propIsActive !== isConn) {
      // sync with parent if needed
    }
  }, [connectionStatus, onStreamStatusChange, onToggleActive, propIsActive]);

  // Throttled quick live predictions when live position arrives
  const fetchLivePredictions = useCallback(
    async (lat, lon) => {
      if (!userId) return;
      const now = performance.now();
      // Throttle predictions to at most once every 3.5s to prevent request storms
      if (now - lastPredictionTimeRef.current < 3500) {
        return;
      }
      lastPredictionTimeRef.current = now;

      if (activePredAbortControllerRef.current) {
        activePredAbortControllerRef.current.abort();
      }
      const controller = new AbortController();
      activePredAbortControllerRef.current = controller;

      try {
        setPredictingNext(true);
        const res = await api.predictNext(
          {
            user_id: userId,
            top_k: 3,
            current_lat: lat,
            current_lon: lon,
            include_features: false,
            include_heatmap: false,
          },
          { signal: controller.signal }
        );
        if (res && res.predictions) {
          setTop3Predictions(res.predictions.slice(0, 3));
        }
      } catch (err) {
        if (err.name !== 'AbortError' && !err.isAborted) {
          // ignore transient live prediction errors
        }
      } finally {
        setPredictingNext(false);
      }
    },
    [userId]
  );

  // Handle latest incoming position
  useEffect(() => {
    if (latestPosition) {
      if (onLivePositionReceived) onLivePositionReceived(latestPosition);
      if (onLivePosition) onLivePosition(latestPosition);
      fetchLivePredictions(latestPosition.lat, latestPosition.lon);
    }
  }, [latestPosition, onLivePositionReceived, onLivePosition, fetchLivePredictions]);

  // Cleanup in-flight predictions on unmount
  useEffect(() => {
    return () => {
      if (activePredAbortControllerRef.current) {
        activePredAbortControllerRef.current.abort();
      }
    };
  }, []);

  const handleToggleSimulatedWalk = () => {
    if (isSimulatingWalk) {
      stopWalkSimulation();
    } else {
      startWalkSimulation();
    }
  };

  const handleSendBrowserGps = () => {
    if (!navigator.geolocation) {
      addToast('Geolocation is not supported by your browser.', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const success = sendLocationUpdate(pos.coords.latitude, pos.coords.longitude);
        if (success) {
          addToast('Streamed current browser GPS coordinate.', 'success');
        } else {
          addToast('Socket not ready. Please wait a moment.', 'warning');
        }
      },
      (err) => {
        addToast(`Could not obtain GPS: ${err.message}`, 'error');
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );
  };

  return (
    <div className="space-y-4">
      {/* Live Connection Waveform Header */}
      <div className="p-3.5 rounded-2xl bg-stone-50/70 dark:bg-stone-900/60 border border-black/[0.06] dark:border-white/[0.08] space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio
              className={`w-4 h-4 ${
                connectionStatus === 'connected' ? 'text-cyan-500 animate-pulse' : 'text-stone-400'
              }`}
            />
            <div>
              <div className="font-display font-bold text-xs text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <span>Live Location Telemetry</span>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    connectionStatus === 'connected'
                      ? 'bg-cyan-500 animate-ping'
                      : connectionStatus === 'connecting'
                      ? 'bg-amber-500'
                      : 'bg-stone-400'
                  }`}
                />
              </div>
              <span className="text-[10px] font-mono text-stone-400 uppercase tracking-wider">
                {connectionStatus === 'connected'
                  ? 'WebSocket 100% Online'
                  : connectionStatus === 'connecting'
                  ? 'Establishing Socket Link...'
                  : 'Socket Disconnected'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (connectionStatus !== 'connected') {
                reconnect();
              }
            }}
            className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold transition-all border ${
              connectionStatus === 'connected'
                ? 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
                : 'bg-stone-100 dark:bg-stone-800 border-black/[0.06] dark:border-white/[0.06] text-stone-600 dark:text-stone-300 hover:text-white'
            }`}
          >
            {connectionStatus === 'connected' ? 'Linked' : 'Reconnect'}
          </button>
        </div>

        {/* Animated Connection Waveform Bars */}
        <div className="h-6 flex items-center justify-between gap-1 px-1 py-1 rounded-lg bg-stone-100 dark:bg-stone-950/80 border border-black/[0.04] dark:border-white/[0.04]">
          {Array.from({ length: 24 }).map((_, i) => (
            <span
              key={i}
              className={`w-1 rounded-full transition-all duration-300 ${
                connectionStatus === 'connected'
                  ? 'bg-cyan-500/80 animate-pulse'
                  : 'bg-stone-300 dark:bg-stone-700/50'
              }`}
              style={{
                height:
                  connectionStatus === 'connected'
                    ? `${Math.max(20, Math.sin(i * 0.45 + Date.now() / 800) * 80 + 20)}%`
                    : '25%',
                animationDelay: `${i * 60}ms`,
              }}
            />
          ))}
        </div>
      </div>

      {/* Live Readout Pill: Lat, Lon, H3 */}
      {latestPosition && (
        <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-stone-900 dark:text-stone-100 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-cyan-600 dark:text-cyan-400 font-bold flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              <span>Current WGS84 Coords</span>
            </span>
            <span className="text-[10px] text-stone-400">Resolution 8</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            <div className="p-2 rounded-xl bg-white/70 dark:bg-stone-900/70 border border-cyan-500/20">
              <span className="text-[10px] text-stone-400 block">Latitude</span>
              <strong className="text-stone-900 dark:text-white tabular-data">
                {latestPosition.lat ? latestPosition.lat.toFixed(6) : '0.000000'}°N
              </strong>
            </div>
            <div className="p-2 rounded-xl bg-white/70 dark:bg-stone-900/70 border border-cyan-500/20">
              <span className="text-[10px] text-stone-400 block">Longitude</span>
              <strong className="text-stone-900 dark:text-white tabular-data">
                {latestPosition.lon ? latestPosition.lon.toFixed(6) : '0.000000'}°E
              </strong>
            </div>
          </div>

          {latestPosition.h3_cell && (
            <div className="p-2 rounded-xl bg-white/70 dark:bg-stone-900/70 border border-cyan-500/20 text-xs font-mono flex items-center justify-between">
              <span className="text-[10px] text-stone-400">Uber H3 Cell</span>
              <span className="text-cyan-600 dark:text-cyan-400 font-bold">{latestPosition.h3_cell}</span>
            </div>
          )}

          {latestPosition.nearest_place && (
            <div className="pt-1 border-t border-cyan-500/20 flex items-center justify-between text-xs">
              <span className="text-stone-500 dark:text-stone-400 text-[11px]">Nearest Venue:</span>
              <span className="font-semibold text-stone-900 dark:text-stone-100 truncate max-w-[160px]">
                {latestPosition.nearest_place.name}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Live Predicted Next Places Preview */}
      {top3Predictions.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-stone-50/70 dark:bg-stone-900/60 border border-black/[0.06] dark:border-white/[0.08] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
              <span>Live Top-3 Next Location</span>
            </span>
            <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
              {predictingNext ? 'Updating...' : 'Real-time'}
            </span>
          </div>

          <div className="space-y-1.5">
            {top3Predictions.map((pred, i) => {
              const catColor = getCategoryColor(pred.category);
              const confPercent = Math.round((pred.probability || pred.confidence || 0) * 100);

              return (
                <div
                  key={pred.place_id || i}
                  className="p-2 rounded-xl bg-white dark:bg-stone-950 border border-black/[0.04] dark:border-white/[0.06] text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold text-stone-400">
                      #{i + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold truncate text-[11px] text-stone-900 dark:text-stone-100">
                        {pred.place_name || pred.name}
                      </div>
                      <div className="text-[9px] font-mono text-stone-400">
                        {pred.category}
                      </div>
                    </div>
                  </div>

                  <span
                    className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: `${catColor}15`,
                      color: catColor,
                      border: `1px solid ${catColor}30`,
                    }}
                  >
                    {confPercent}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Simulator Action Buttons */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={handleToggleSimulatedWalk}
          className={`w-full py-2.5 px-3 rounded-xl text-xs font-mono font-bold transition-all flex items-center justify-center gap-2 shadow-sm ${
            isSimulatingWalk
              ? 'bg-rose-500 text-white hover:bg-rose-600'
              : 'bg-cyan-500 text-white hover:bg-cyan-600 shadow-hud-cyan'
          }`}
        >
          {isSimulatingWalk ? (
            <>
              <Square className="w-3.5 h-3.5" />
              <span>Halt Walk Simulation</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" />
              <span>Simulate Walk Stream</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleSendBrowserGps}
          className="w-full py-2 px-3 rounded-xl text-xs font-mono font-medium border border-black/[0.08] dark:border-white/[0.08] bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition-colors flex items-center justify-center gap-2"
        >
          <Navigation className="w-3.5 h-3.5 text-emerald-500" />
          <span>Send Single Browser GPS Ping</span>
        </button>
      </div>

      {/* Event Stream Log */}
      <div className="space-y-1.5 pt-1">
        <div className="text-[10px] font-mono uppercase tracking-wider text-stone-400 dark:text-stone-500">
          Telemetry Socket Events
        </div>
        <div className="space-y-1 max-h-32 overflow-y-auto font-mono text-[10px]">
          {recentEvents.length === 0 ? (
            <div className="text-stone-400 dark:text-stone-600 italic py-2 text-center">
              Awaiting telemetry packets...
            </div>
          ) : (
            recentEvents.map((ev, i) => (
              <div
                key={i}
                className="p-1.5 rounded-lg bg-stone-50 dark:bg-stone-950/60 border border-black/[0.04] dark:border-white/[0.04] flex items-center justify-between text-stone-600 dark:text-stone-300"
              >
                <span className="truncate pr-2">{ev.text}</span>
                <span className="text-[9px] text-stone-400 shrink-0">
                  {new Date(ev.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default LiveLocationPanel;
