import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import ChartTooltip from './ChartTooltip';
import {
  GitCompare,
  TrendingUp,
  Zap,
  CheckCircle2,
  ToggleLeft,
  ToggleRight,
  ShieldAlert,
} from 'lucide-react';

export const AbTestingPanel = ({
  abSummary = [],
  abTestingEnabled = true,
  activeModelVersion = 'v2.0',
  onRefresh,
}) => {
  const { isDark } = useTheme();
  const { addToast } = useToast();
  const [toggling, setToggling] = useState(false);

  const handleToggleAbTesting = async () => {
    try {
      setToggling(true);
      await api.switchModelVersion({
        model_version: activeModelVersion,
        ab_testing_enabled: !abTestingEnabled,
      });
      addToast(
        `A/B Traffic Splitting ${!abTestingEnabled ? 'Enabled' : 'Disabled'}`,
        'success'
      );
      if (onRefresh) onRefresh();
    } catch (err) {
      addToast(`Failed to toggle A/B testing: ${err.message}`, 'error');
    } finally {
      setToggling(false);
    }
  };

  // Prepare chart data
  const chartData = abSummary.map((item) => {
    const label =
      item.ab_variant === 'A'
        ? 'Variant A (v1.0)'
        : item.ab_variant === 'B'
        ? 'Variant B (v2.0)'
        : item.ab_variant === 'production'
        ? 'Production (v2.0)'
        : item.ab_variant;

    return {
      variant: label,
      'Live Accuracy': Number(item.live_accuracy_pct.toFixed(1)),
      'Avg Latency': Number(item.avg_latency_ms.toFixed(1)),
      Predictions: item.total_predictions,
      Feedback: item.feedback_count,
    };
  });

  const axisColor = isDark ? '#71717a' : '#a1a1aa';
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)';

  return (
    <div className="p-5 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-6">
      {/* Header & Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-display font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-cyan-500" />
            Live Online A/B Experimentation
          </h3>
          <p className="text-xs font-sans text-stone-500 dark:text-stone-400 mt-0.5">
            Deterministic traffic splitting: Even User IDs $\rightarrow$ Variant A (v1.0), Odd User IDs $\rightarrow$ Variant B (v2.0).
          </p>
        </div>

        <button
          onClick={handleToggleAbTesting}
          disabled={toggling}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-mono font-bold transition-all border ${
            abTestingEnabled
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 shadow-hud-emerald'
              : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-black/[0.06] dark:border-white/[0.06]'
          }`}
        >
          {abTestingEnabled ? (
            <ToggleRight className="w-5 h-5 text-emerald-500" />
          ) : (
            <ToggleLeft className="w-5 h-5 text-stone-400" />
          )}
          <span>{abTestingEnabled ? 'A/B Splitting: ACTIVE' : 'A/B Splitting: DISABLED'}</span>
        </button>
      </div>

      {/* Cards: Summary per Variant */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {abSummary.map((item) => {
          const isA = item.ab_variant === 'A';
          const isB = item.ab_variant === 'B';

          return (
            <div
              key={`${item.ab_variant}-${item.model_version}`}
              className="p-3.5 rounded-xl border border-black/[0.06] dark:border-white/[0.06] bg-stone-50/60 dark:bg-stone-950/40 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-stone-900 dark:text-stone-100">
                  {isA
                    ? 'Variant A (v1.0)'
                    : isB
                    ? 'Variant B (v2.0)'
                    : item.ab_variant === 'production'
                    ? 'Production (v2.0)'
                    : item.ab_variant}
                </span>
                <span className="font-mono text-[10px] text-stone-400">
                  {item.model_version}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 font-mono">
                <div>
                  <span className="text-[10px] text-stone-400 block">Total Requests</span>
                  <span className="font-bold text-stone-900 dark:text-stone-100 text-sm tabular-data">
                    {item.total_predictions}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-stone-400 block">Feedback / Rec</span>
                  <span className="font-bold text-cyan-600 dark:text-cyan-400 text-sm tabular-data">
                    {item.feedback_count} / {item.correct_count}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-stone-400 block">Live Accuracy</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm tabular-data">
                    {item.live_accuracy_pct}%
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-stone-400 block">Avg Latency</span>
                  <span className="font-bold text-stone-700 dark:text-zinc-300 text-sm tabular-data">
                    {item.avg_latency_ms.toFixed(1)} ms
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Comparison Chart */}
      {chartData.length > 0 && (
        <div className="pt-2">
          <span className="text-xs font-mono font-bold text-stone-700 dark:text-stone-300 block mb-2">
            Live Accuracy % vs Average Latency per Variant
          </span>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
                <defs>
                  <linearGradient id="abAccuracy" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity={0.9} />
                    <stop offset="100%" stopColor="#059669" stopOpacity={0.75} />
                  </linearGradient>
                  <linearGradient id="abLatency" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.9} />
                    <stop offset="100%" stopColor="#0891B2" stopOpacity={0.75} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="variant" stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="Live Accuracy" fill="url(#abAccuracy)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Avg Latency" fill="url(#abLatency)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};

export default AbTestingPanel;
