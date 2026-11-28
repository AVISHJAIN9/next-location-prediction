import React from 'react';
import {
  Sparkles,
  GitBranch,
  Layers,
  Code2,
  Zap,
  RefreshCw,
  Swords,
  Crosshair,
  RotateCcw,
} from 'lucide-react';
import AnimatedNumber from '../common/AnimatedNumber';

export const PredictControls = ({
  params,
  onChangeParams,
  onRunPredict,
  loading,
  predictionResult,
  onOpenFeatureInspector,
  // Model Duel props
  isDuelMode = false,
  onToggleDuelMode,
  // Teleport counterfactual props
  teleportActive = false,
  onToggleTeleport,
  isTeleported = false,
  onResetTeleport,
}) => {
  const modelName = predictionResult?.model_name || 'Statistical Markov';
  const modelVersion = predictionResult?.model_version || 'v1.0';
  const abVariant = predictionResult?.ab_variant || 'A';
  const latencyMs = predictionResult?.latency_ms ?? 14.2;
  const cacheHit = predictionResult?.cache_hit ?? false;
  const isColdStart = predictionResult?.is_cold_start ?? false;

  return (
    <>
      {/* Top-Left Floating Inference Controls Pill */}
      <div className="absolute top-4 left-4 z-[500] flex flex-wrap items-center gap-2">
        {/* Model Duel Toggle Pill */}
        <button
          type="button"
          onClick={onToggleDuelMode}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-2xl glass-hud border text-xs font-mono font-bold transition-all shadow-lg ${
            isDuelMode
              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-hud-emerald'
              : 'border-black/[0.08] dark:border-white/[0.08] text-stone-400 hover:text-stone-100'
          }`}
          title="Compare v1.0 Markov vs v2.0 Context Routine Side-by-Side in 3D"
        >
          <Swords className={`w-3.5 h-3.5 ${isDuelMode ? 'text-emerald-400' : 'text-stone-400'}`} />
          <span>Model Duel</span>
          {isDuelMode && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping ml-0.5" />
          )}
        </button>

        {/* Model Selector Pill (Disabled/Hidden in Duel Mode) */}
        {!isDuelMode && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-lg text-xs font-mono">
            <GitBranch className="w-3.5 h-3.5 text-cyan-500" />
            <select
              value={params.modelOverride || 'auto'}
              onChange={(e) =>
                onChangeParams({
                  ...params,
                  modelOverride: e.target.value === 'auto' ? null : e.target.value,
                })
              }
              className="bg-transparent font-bold text-stone-900 dark:text-stone-100 focus:outline-none cursor-pointer text-xs"
            >
              <option value="auto">Auto (v3.0 Ensemble)</option>
              <option value="v3.0">v3.0 (3-Way Ensemble)</option>
              <option value="v2.0">v2.0 (Routine Baseline)</option>
              <option value="v1.0">v1.0 (Markov Baseline)</option>
            </select>
          </div>
        )}

        {/* Teleport Origin Counterfactual Toggle */}
        <button
          type="button"
          onClick={onToggleTeleport}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-2xl glass-hud border text-xs font-mono font-bold transition-all shadow-lg ${
            teleportActive
              ? 'bg-amber-500/25 border-amber-500/60 text-amber-300 shadow-hud-amber animate-pulse'
              : isTeleported
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
              : 'border-black/[0.08] dark:border-white/[0.08] text-stone-400 hover:text-stone-100'
          }`}
          title="Click anywhere on the 3D map to simulate predicting from that coordinate"
        >
          <Crosshair className="w-3.5 h-3.5 text-amber-400" />
          <span>{teleportActive ? 'Targeting...' : isTeleported ? 'Simulated Origin' : 'Teleport'}</span>
        </button>

        {/* Top-K Segmented Toggle */}
        <div className="flex items-center p-0.5 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-lg text-xs font-mono">
          <span className="px-2 text-[10px] text-stone-400 font-bold uppercase">Top-K</span>
          {[3, 5, 10].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onChangeParams({ ...params, topK: k })}
              className={`px-2 py-1 rounded-xl text-xs font-bold transition-all ${
                params.topK === k
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        {/* Overlay Switches: 3D Towers & Flight Arcs */}
        <div className="hidden sm:flex items-center gap-1 p-1 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-lg text-xs font-mono">
          {/* H3 Towers Toggle */}
          <button
            type="button"
            onClick={() => onChangeParams({ ...params, includeHeatmap: !params.includeHeatmap })}
            className={`px-2.5 py-1 rounded-xl transition-all ${
              params.includeHeatmap
                ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold'
                : 'text-stone-400 hover:text-stone-700 dark:hover:text-stone-200'
            }`}
          >
            3D Towers
          </button>

          {/* Flight Arcs Toggle */}
          <button
            type="button"
            onClick={() => onChangeParams({ ...params, showConnectors: !params.showConnectors })}
            className={`px-2.5 py-1 rounded-xl transition-all ${
              params.showConnectors
                ? 'bg-cyan-500/15 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300 font-bold'
                : 'text-stone-400 hover:text-stone-700 dark:hover:text-stone-200'
            }`}
          >
            Flight Arcs
          </button>

          {/* 37 Features Trigger */}
          {onOpenFeatureInspector && (
            <button
              type="button"
              onClick={onOpenFeatureInspector}
              className="px-2 py-1 rounded-xl text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 flex items-center gap-1 transition-colors"
              title="Inspect 37 ML Features"
            >
              <Code2 className="w-3.5 h-3.5 text-emerald-500" />
              <span className="hidden md:inline">37 Features</span>
            </button>
          )}
        </div>

        {/* Glowing Emerald Run Inference Button */}
        <button
          onClick={onRunPredict}
          disabled={loading}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-2xl font-mono text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 shadow-hud-emerald backdrop-blur-xl transition-all disabled:opacity-50"
        >
          {loading ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          <span>{loading ? 'Inferring...' : isDuelMode ? 'Run Duel' : 'Run Inference'}</span>
        </button>
      </div>

      {/* Top-Center Floating Telemetry Strip */}
      <div className="hidden lg:flex absolute top-4 left-1/2 -translate-x-1/2 z-[500] items-center gap-2 p-1.5 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-lg text-xs font-mono">
        {/* Model & Version */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-stone-100/60 dark:bg-stone-800/60 text-stone-700 dark:text-stone-300">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-bold">{isDuelMode ? 'Duel Mode (v1.0 vs v2.0)' : modelVersion}</span>
          {!isDuelMode && (
            <span className={`text-[10px] px-1.5 py-0.5 rounded ${modelVersion === 'v3.0' ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold' : 'text-stone-400'}`}>
              {modelVersion === 'v3.0' ? 'Production Ensemble' : 'Baseline Stub'}
            </span>
          )}
        </div>

        {/* A/B Variant */}
        {!isDuelMode && (
          <div className="px-2 py-1 rounded-xl bg-stone-100/60 dark:bg-stone-800/60 text-stone-600 dark:text-stone-400 text-[11px]">
            Variant: <strong className="text-cyan-500">{abVariant}</strong>
          </div>
        )}

        {/* Live Latency SLA Pill */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-stone-100/60 dark:bg-stone-800/60">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              latencyMs < 300 ? 'bg-emerald-500' : 'bg-rose-500'
            }`}
          />
          <span className="text-stone-900 dark:text-stone-100 font-bold tabular-data">
            <AnimatedNumber value={latencyMs} decimals={1} suffix=" ms" />
          </span>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
            &lt;300ms SLA
          </span>
        </div>

        {/* Cache Hit vs Fresh */}
        <div
          className={`px-2 py-1 rounded-xl text-[10px] font-bold flex items-center gap-1 ${
            cacheHit
              ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-500/25'
              : 'bg-stone-200/60 dark:bg-stone-800/60 text-stone-500'
          }`}
        >
          {cacheHit && <Zap className="w-3 h-3 text-cyan-500" />}
          <span>{cacheHit ? 'CACHE HIT' : 'FRESH EVAL'}</span>
        </div>

        {/* Cold Start Indicator if active */}
        {isColdStart && (
          <div className="px-2 py-1 rounded-xl text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
            COLD START
          </div>
        )}
      </div>
    </>
  );
};

export default PredictControls;
