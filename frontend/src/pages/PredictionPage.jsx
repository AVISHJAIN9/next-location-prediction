import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import PredictControls from '../components/predict/PredictControls';
import PredictionMap from '../components/predict/PredictionMap';
import PredictionRankList from '../components/predict/PredictionRankList';
import ExplanationPanel from '../components/predict/ExplanationPanel';
import FeedbackWidget from '../components/predict/FeedbackWidget';
import WhatIfTimeSimulator from '../components/predict/WhatIfTimeSimulator';
import FeatureInspectorDrawer from '../components/predict/FeatureInspectorDrawer';
import ModelDuelPanel from '../components/predict/ModelDuelPanel';
import SkeletonLoader from '../components/common/SkeletonLoader';
import ErrorBanner from '../components/common/ErrorBanner';
import EmptyState from '../components/common/EmptyState';
import ErrorBoundary from '../components/common/ErrorBoundary';
import {
  Sparkles,
  PanelRightClose,
  PanelRightOpen,
  Swords,
} from 'lucide-react';

// Module-level in-memory cache keyed by user_id for fast warm route transitions (<50ms)
const _cachedPredictionByUser = new Map();
const _cachedRealCoordsByUser = new Map();

export const PredictionPage = () => {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [predictionResult, setPredictionResult] = useState(() =>
    user?.id ? _cachedPredictionByUser.get(user.id) || null : null
  );
  const [selectedPrediction, setSelectedPrediction] = useState(() => {
    const cached = user?.id ? _cachedPredictionByUser.get(user.id) : null;
    return cached?.predictions?.[0] || null;
  });
  const [hoveredPlaceId, setHoveredPlaceId] = useState(null);

  // Prediction control parameters
  const [params, setParams] = useState({
    topK: 5,
    modelOverride: null, // null | 'v1.0' | 'v2.0'
    timestamp: '',
    includeHeatmap: true,
    showConnectors: true,
    includeFeatures: true,
  });

  // Coordinates management: real history vs simulated teleport
  const [realCoords, setRealCoords] = useState(() =>
    user?.id && _cachedRealCoordsByUser.has(user.id)
      ? _cachedRealCoordsByUser.get(user.id)
      : null
  );
  const [simulatedCoords, setSimulatedCoords] = useState(null);
  const [teleportActive, setTeleportActive] = useState(false);

  // Side-by-Side Model Duel Mode (v1.0 vs v2.0)
  const [isDuelMode, setIsDuelMode] = useState(false);
  const [duelResultV1, setDuelResultV1] = useState(null);
  const [duelResultV2, setDuelResultV2] = useState(null);

  // Floating Side Dock & Drawers
  const [intelligenceDockOpen, setIntelligenceDockOpen] = useState(true);
  const [featureInspectorOpen, setFeatureInspectorOpen] = useState(false);

  const activePredAbortControllerRef = useRef(null);
  const locationAbortControllerRef = useRef(null);

  // Load last known location from user history as origin with AbortController
  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    locationAbortControllerRef.current = controller;

    const fetchLastKnownLocation = async () => {
      if (!user?.id) return;
      try {
        const res = await api.getHistory(user.id, { limit: 1 }, { signal: controller.signal });
        const checkins = res.checkins || res.check_ins || [];
        if (mounted && checkins.length > 0) {
          const coords = [checkins[0].lat, checkins[0].lon];
          _cachedRealCoordsByUser.set(user.id, coords);
          setRealCoords(coords);
        } else if (mounted) {
          const defaultCoords = user?.name?.startsWith('TKY') ? [35.6762, 139.6503] : [40.7128, -74.006];
          _cachedRealCoordsByUser.set(user.id, defaultCoords);
          setRealCoords(defaultCoords);
        }
      } catch (err) {
        if (err.name !== 'AbortError' && !err.isAborted && mounted) {
          const defaultCoords = user?.name?.startsWith('TKY') ? [35.6762, 139.6503] : [40.7128, -74.006];
          setRealCoords(defaultCoords);
        }
      }
    };
    fetchLastKnownLocation();
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [user?.id, user?.name]);

  // Read optional simDay and simHour query parameters from Circadian Matrix cross-link
  useEffect(() => {
    const simDay = searchParams.get('simDay');
    const simHour = searchParams.get('simHour');
    if (simDay !== null && simHour !== null) {
      const targetDay = parseInt(simDay, 10);
      const targetHour = parseInt(simHour, 10);
      const d = new Date();
      const currentDay = d.getDay();
      const diff = (targetDay + 7 - currentDay) % 7;
      d.setDate(d.getDate() + (diff === 0 ? 0 : diff));
      d.setHours(targetHour, 0, 0, 0);
      const isoString = d.toISOString().slice(0, 16);
      setParams((p) => ({ ...p, timestamp: isoString }));
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      addToast(
        `Loaded Circadian slot: ${dayNames[targetDay]} ${String(targetHour).padStart(2, '0')}:00`,
        'info'
      );
    }
  }, [searchParams, addToast]);

  // Execute Prediction API Call (Supports single model or dual concurrent duel)
  const executePrediction = useCallback(
    async (overrideTimestamp = null, overrideCoords = null, forceDuel = null) => {
      if (!user?.id) return;

      if (activePredAbortControllerRef.current) {
        activePredAbortControllerRef.current.abort();
      }
      const controller = new AbortController();
      activePredAbortControllerRef.current = controller;

      try {
        setLoading(true);
        setError(null);

        const effectiveTimestamp =
          overrideTimestamp !== null ? overrideTimestamp : params.timestamp;
        const effectiveCoords = overrideCoords || simulatedCoords || realCoords;
        const runningDuel = forceDuel !== null ? forceDuel : isDuelMode;

        const basePayload = {
          user_id: user.id,
          top_k: params.topK,
          current_lat: effectiveCoords ? effectiveCoords[0] : undefined,
          current_lon: effectiveCoords ? effectiveCoords[1] : undefined,
          timestamp: effectiveTimestamp ? new Date(effectiveTimestamp).toISOString() : undefined,
          include_heatmap: params.includeHeatmap,
          include_features: params.includeFeatures,
        };

        if (runningDuel) {
          // Execute TWO concurrent predictions for Model Duel
          const [resV1, resV2] = await Promise.all([
            api.predictNext({ ...basePayload, model_override: 'v1.0' }, { signal: controller.signal }),
            api.predictNext({ ...basePayload, model_override: 'v2.0' }, { signal: controller.signal }),
          ]);

          setDuelResultV1(resV1);
          setDuelResultV2(resV2);
          setPredictionResult(resV2);

          if (resV2.predictions && resV2.predictions.length > 0) {
            setSelectedPrediction(resV2.predictions[0]);
          }
        } else {
          // Single Model Inference
          const payload = {
            ...basePayload,
            model_override: params.modelOverride || undefined,
          };

          const result = await api.predictNext(payload, { signal: controller.signal });
          _cachedPredictionByUser.set(user.id, result);
          setPredictionResult(result);

          if (result.predictions && result.predictions.length > 0) {
            setSelectedPrediction((prev) => {
              if (prev && result.predictions.some((p) => p.place_id === prev.place_id)) {
                return result.predictions.find((p) => p.place_id === prev.place_id);
              }
              return result.predictions[0];
            });
          } else {
            setSelectedPrediction(null);
          }
        }
      } catch (err) {
        if (err.name !== 'AbortError' && !err.isAborted) {
          setError(err.message || 'Prediction request failed.');
          addToast(`Prediction error: ${err.message}`, 'error');
        }
      } finally {
        setLoading(false);
      }
    },
    [user?.id, params, simulatedCoords, realCoords, isDuelMode, addToast]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (activePredAbortControllerRef.current) {
        activePredAbortControllerRef.current.abort();
      }
    };
  }, []);

  // Auto-run prediction on mount and when key params change
  useEffect(() => {
    if (user?.id && (simulatedCoords || realCoords)) {
      executePrediction();
    }
  }, [user?.id, realCoords, params.topK, params.modelOverride]); // eslint-disable-line react-hooks/exhaustive-deps

  // Handle Counterfactual Click-to-Teleport
  const handleTeleport = (clickedCoords) => {
    setSimulatedCoords(clickedCoords);
    setTeleportActive(false);
    addToast(
      `Teleported anchor to ${clickedCoords[0].toFixed(4)}°N, ${clickedCoords[1].toFixed(4)}°E`,
      'info'
    );
    executePrediction(null, clickedCoords);
  };

  const handleResetTeleport = () => {
    setSimulatedCoords(null);
    setTeleportActive(false);
    addToast('Restored origin to user GPS history anchor', 'info');
    executePrediction(null, realCoords);
  };

  // Toggle Model Duel
  const handleToggleDuelMode = () => {
    const nextDuelState = !isDuelMode;
    setIsDuelMode(nextDuelState);
    executePrediction(null, null, nextDuelState);
  };

  const handleSelectPrediction = (place) => {
    setSelectedPrediction(place);
  };

  const activeOrigin = simulatedCoords || realCoords;

  return (
    <div className="relative w-full h-[calc(100vh-52px)] overflow-hidden bg-stone-900 select-none">
      {/* Top Floating Control Strip & Telemetry Strip */}
      <PredictControls
        params={params}
        onChangeParams={setParams}
        onRunPredict={() => executePrediction()}
        loading={loading}
        predictionResult={predictionResult}
        onOpenFeatureInspector={() => setFeatureInspectorOpen(true)}
        isDuelMode={isDuelMode}
        onToggleDuelMode={handleToggleDuelMode}
        teleportActive={teleportActive}
        onToggleTeleport={() => setTeleportActive((prev) => !prev)}
        isTeleported={Boolean(simulatedCoords)}
        onResetTeleport={handleResetTeleport}
      />

      {/* Toggle Right Intelligence Dock Button (Top-Right Glass HUD) */}
      <div className="absolute top-4 right-4 z-[500] flex items-center gap-1.5 p-1 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-xl">
        <button
          onClick={() => setIntelligenceDockOpen(!intelligenceDockOpen)}
          className="p-1.5 rounded-xl text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.05] transition-colors flex items-center gap-1.5 text-xs font-mono"
          title={intelligenceDockOpen ? 'Collapse intelligence dock' : 'Expand intelligence dock'}
        >
          {intelligenceDockOpen ? (
            <PanelRightClose className="w-4 h-4" />
          ) : (
            <>
              <PanelRightOpen className="w-4 h-4" />
              <span className="hidden sm:inline font-bold">
                {isDuelMode ? 'Duel Intel' : 'Top-K Intel'}
              </span>
            </>
          )}
        </button>
      </div>

      {/* Main Full-Bleed 3D WebGL Prediction Map */}
      <div className="w-full h-full">
        {loading && !predictionResult ? (
          <SkeletonLoader variant="map" className="w-full h-full" />
        ) : (
          <ErrorBoundary variant="widget" fallbackTitle="3D Prediction Canvas Error">
            <PredictionMap
              predictions={predictionResult?.predictions || []}
              heatmapCells={params.includeHeatmap ? predictionResult?.heatmap_cells || [] : []}
              currentCoords={activeOrigin || (user?.name?.startsWith('TKY') ? [35.6762, 139.6503] : [40.7128, -74.006])}
              selectedPlaceId={selectedPrediction?.place_id}
              hoveredPlaceId={hoveredPlaceId}
              onSelectPrediction={handleSelectPrediction}
              showConnectors={params.showConnectors}
              showHeatmap={params.includeHeatmap}
              teleportActive={teleportActive}
              isTeleported={Boolean(simulatedCoords)}
              onTeleport={handleTeleport}
              onResetTeleport={handleResetTeleport}
              isDuelMode={isDuelMode}
              duelPredictionsV1={duelResultV1?.predictions || []}
              duelPredictionsV2={duelResultV2?.predictions || []}
            />
          </ErrorBoundary>
        )}
      </div>

      {/* Interactive 24-Hour "What-If" Temporal Scrubber Dock with Day Sweep */}
      <div className="absolute bottom-4 left-4 right-4 sm:left-6 sm:right-auto z-[500] pointer-events-none">
        <div className="pointer-events-auto">
          <WhatIfTimeSimulator
            timestamp={params.timestamp}
            onChangeTimestamp={(newTs) => setParams((p) => ({ ...p, timestamp: newTs }))}
            onRunInference={(newTs) => executePrediction(newTs)}
          />
        </div>
      </div>

      {/* Floating Right Intelligence Dock (390px on desktop) */}
      <AnimatePresence>
        {intelligenceDockOpen && (
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 30 }}
            transition={{ type: 'spring', damping: 25, stiffness: 220 }}
            className="absolute top-16 right-4 bottom-4 z-[500] w-84 sm:w-96 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-2xl flex flex-col overflow-hidden backdrop-blur-2xl"
          >
            {/* Dock Header */}
            <div className="p-3 border-b border-black/[0.06] dark:border-white/[0.06] bg-stone-50/50 dark:bg-stone-950/40 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {isDuelMode ? (
                  <Swords className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Sparkles className="w-4 h-4 text-emerald-500" />
                )}
                <span className="font-display font-bold text-xs text-stone-900 dark:text-stone-100">
                  {isDuelMode ? 'Model Duel Intelligence' : 'Spatial Intelligence Stream'}
                </span>
              </div>
              <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                {isDuelMode ? 'v1.0 vs v2.0' : `Top-${predictionResult?.predictions?.length || params.topK}`}
              </span>
            </div>

            {/* Scrollable Dock Content */}
            <div className="flex-1 overflow-y-auto p-3 space-y-4 pr-2">
              {error ? (
                <ErrorBanner message={error} onRetry={() => executePrediction()} />
              ) : isDuelMode ? (
                // Model Duel View (v1.0 vs v2.0)
                <ModelDuelPanel
                  duelResultV1={duelResultV1}
                  duelResultV2={duelResultV2}
                  selectedPlaceId={selectedPrediction?.place_id}
                  hoveredPlaceId={hoveredPlaceId}
                  onSelectPrediction={handleSelectPrediction}
                  onHoverPrediction={setHoveredPlaceId}
                />
              ) : !predictionResult?.predictions || predictionResult.predictions.length === 0 ? (
                <EmptyState
                  icon={Sparkles}
                  title="No Predictions"
                  subtitle="Trigger inference to rank candidate destinations."
                  actionLabel="Run Inference"
                  onAction={() => executePrediction()}
                />
              ) : (
                // Standard Single-Model Studio View
                <>
                  {/* Ranked Prediction Cards */}
                  <PredictionRankList
                    predictions={predictionResult.predictions}
                    selectedPlaceId={selectedPrediction?.place_id}
                    hoveredPlaceId={hoveredPlaceId}
                    onSelectPrediction={handleSelectPrediction}
                    onHoverPrediction={setHoveredPlaceId}
                  />

                  {/* Explainability & Feature Drivers */}
                  <ExplanationPanel
                    selectedPrediction={selectedPrediction}
                    onOpenFeatureInspector={() => setFeatureInspectorOpen(true)}
                  />

                  {/* Ground-Truth User Feedback Widget */}
                  <FeedbackWidget
                    predictionId={predictionResult.prediction_id}
                    top1PlaceName={predictionResult.predictions[0]?.name}
                  />
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 37-Feature Store Telemetry Slide-over Drawer */}
      <FeatureInspectorDrawer
        isOpen={featureInspectorOpen}
        onClose={() => setFeatureInspectorOpen(false)}
        contextFeatures={predictionResult?.context_features}
      />
    </div>
  );
};

export default PredictionPage;
