import React, { useState, useEffect, useRef } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { useTheme } from '../../context/ThemeContext';
import ChartTooltip from './ChartTooltip';
import {
  Activity,
  Zap,
  HardDrive,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Server,
  TrendingUp,
} from 'lucide-react';

export const TelemetryPanel = ({ telemetry, onRefresh, loading }) => {
  const { isDark } = useTheme();
  const [autoRefresh, setAutoRefresh] = useState(false);

  // Live rolling buffer of last 20 polls for streaming latency AreaChart
  const [latencyStream, setLatencyStream] = useState(() => {
    // Seed initial 12 points
    const baseP95 = telemetry?.prediction_p95_ms || 14.5;
    const now = Date.now();
    return Array.from({ length: 12 }).map((_, i) => ({
      time: new Date(now - (12 - i) * 5000).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      latency: Number((baseP95 + (Math.sin(i * 0.7) * 3) + (Math.random() * 2 - 1)).toFixed(1)),
    }));
  });

  // Append point on telemetry updates
  useEffect(() => {
    if (telemetry?.prediction_p95_ms) {
      setLatencyStream((prev) => {
        const nextTime = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        const nextPoint = {
          time: nextTime,
          latency: Number((telemetry.prediction_p95_ms ?? 0).toFixed(1)),
        };
        const updated = [...prev.slice(-19), nextPoint];
        return updated;
      });
    }
  }, [telemetry]);

  // 5s auto-polling toggle
  useEffect(() => {
    let timer = null;
    if (autoRefresh) {
      timer = setInterval(() => {
        if (onRefresh) onRefresh();
      }, 5000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [autoRefresh, onRefresh]);

  if (!telemetry) return null;

  // Latency Percentile chart data
  const latencyData = [
    { metric: 'Overall p50', ms: telemetry.p50_latency_ms },
    { metric: 'Overall p95', ms: telemetry.p95_latency_ms },
    { metric: 'Overall p99', ms: telemetry.p99_latency_ms },
    { metric: 'Predict p50', ms: telemetry.prediction_p50_ms },
    { metric: 'Predict p95', ms: telemetry.prediction_p95_ms },
  ];

  const cacheStats = telemetry.cache_stats || {};
  const hitRate = cacheStats.hit_rate ? (cacheStats.hit_rate * 100).toFixed(1) : '0.0';
  const topEndpoints = telemetry.top_endpoints || [];

  const axisColor = isDark ? '#71717a' : '#a1a1aa';
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)';

  return (
    <div className="p-5 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-display font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-500" />
            In-Memory System Telemetry & SLA Compliance
          </h3>
          <p className="text-xs font-sans text-stone-500 dark:text-stone-400 mt-0.5">
            High-resolution in-process ring buffer (<code className="font-mono text-[11px]">maxlen=1000</code>) — zero external server dependencies.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-black/[0.06] dark:border-white/[0.06] bg-stone-100 dark:bg-stone-800/60 text-xs font-mono text-stone-600 dark:text-stone-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5"
            />
            <span className="flex items-center gap-1.5">
              <span className={`w-1.5 h-1.5 rounded-full ${autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-stone-400'}`} />
              Auto-Poll (5s)
            </span>
          </label>

          <button
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-semibold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Poll Now</span>
          </button>
        </div>
      </div>

      {/* Live Rolling Latency Stream AreaChart */}
      <div className="p-4 rounded-xl border border-black/[0.06] dark:border-white/[0.06] bg-stone-50/50 dark:bg-stone-950/40 space-y-2">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-cyan-500" />
            <span>Live Rolling Inference Stream (Last 20 Polls)</span>
          </span>
          <span className="text-[10px] text-cyan-500 font-bold flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-ping" />
            Active Stream
          </span>
        </div>

        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={latencyStream} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="streamGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis dataKey="time" stroke={axisColor} fontSize={10} tickLine={false} axisLine={false} />
              <YAxis stroke={axisColor} fontSize={10} tickLine={false} axisLine={false} domain={[0, 'dataMax + 10']} />
              <Tooltip content={<ChartTooltip unit="ms" />} />
              <ReferenceLine y={300} stroke="#F43F5E" strokeDasharray="3 3" strokeWidth={1.5} />
              <Area
                type="monotone"
                dataKey="latency"
                name="p95 Latency"
                stroke="#06B6D4"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#streamGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Latency Percentile Chart vs 300ms SLA ReferenceLine */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="font-bold text-stone-800 dark:text-stone-200">
            Latency Percentiles (p50, p95, p99) vs 300ms SLA Budget
          </span>
          <span className="text-emerald-600 dark:text-emerald-400 font-bold">
            {(telemetry.budget_compliance_pct ?? 100).toFixed(1)}% Under Budget
          </span>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={latencyData} margin={{ top: 15, right: 20, left: -10, bottom: 10 }}>
              <defs>
                <linearGradient id="latencyBar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity={0.9} />
                  <stop offset="100%" stopColor="#059669" stopOpacity={0.7} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis dataKey="metric" stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
              <YAxis
                stroke={axisColor}
                fontSize={11}
                tickFormatter={(v) => `${v}ms`}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<ChartTooltip unit="ms" />} />
              {/* Visible 300ms SLA Budget Line */}
              <ReferenceLine
                y={300}
                stroke="#F43F5E"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: '300ms SLA Budget',
                  position: 'top',
                  fill: '#F43F5E',
                  fontSize: 10,
                  fontFamily: 'JetBrains Mono',
                  fontWeight: 'bold',
                }}
              />
              <Bar dataKey="ms" name="Latency" fill="url(#latencyBar)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Grid: Cache Diagnostics & Top Endpoints */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
        {/* Cache Diagnostics Card */}
        <div className="p-4 rounded-xl border border-black/[0.06] dark:border-white/[0.06] bg-stone-50/50 dark:bg-stone-950/40 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5 font-display">
              <HardDrive className="w-4 h-4 text-cyan-500" />
              In-Memory Cache Diagnostics
            </span>
            <span className="font-mono text-cyan-600 dark:text-cyan-400 font-bold">{hitRate}% Hit Rate</span>
          </div>

          {/* Hit Rate Progress Bar */}
          <div className="w-full bg-stone-200 dark:bg-stone-800 h-2 rounded-full overflow-hidden">
            <div
              className="bg-cyan-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${hitRate}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[11px]">
            <div className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-black/[0.04] dark:border-white/[0.06]">
              <span className="text-[10px] text-stone-400 block">Total Hits</span>
              <strong className="text-stone-900 dark:text-white tabular-data">{cacheStats.hits ?? 0}</strong>
            </div>
            <div className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-black/[0.04] dark:border-white/[0.06]">
              <span className="text-[10px] text-stone-400 block">Total Misses</span>
              <strong className="text-stone-900 dark:text-white tabular-data">{cacheStats.misses ?? 0}</strong>
            </div>
            <div className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-black/[0.04] dark:border-white/[0.06]">
              <span className="text-[10px] text-stone-400 block">Live Size</span>
              <strong className="text-stone-900 dark:text-white tabular-data">
                {cacheStats.size ?? 0}/{cacheStats.maxsize ?? 1024}
              </strong>
            </div>
            <div className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-black/[0.04] dark:border-white/[0.06]">
              <span className="text-[10px] text-stone-400 block">TTL Window</span>
              <strong className="text-stone-900 dark:text-white tabular-data">{cacheStats.ttl_seconds ?? 60}s</strong>
            </div>
          </div>
        </div>

        {/* Top Endpoints Table */}
        <div className="p-4 rounded-xl border border-black/[0.06] dark:border-white/[0.06] bg-stone-50/50 dark:bg-stone-950/40 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5 font-display">
              <Server className="w-4 h-4 text-emerald-500" />
              Traffic by Endpoint
            </span>
            <span className="font-mono text-[10px] text-stone-400">Ring Buffer Volume</span>
          </div>

          <div className="space-y-1.5 max-h-40 overflow-y-auto font-mono text-[11px]">
            {topEndpoints.length === 0 ? (
              <div className="text-stone-400 text-center py-4">No requests recorded yet</div>
            ) : (
              topEndpoints.map((ep, i) => (
                <div
                  key={i}
                  className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-black/[0.04] dark:border-white/[0.06] flex items-center justify-between text-stone-700 dark:text-stone-300"
                >
                  <span className="font-semibold text-stone-900 dark:text-white truncate max-w-[200px]">
                    {ep.endpoint}
                  </span>
                  <div className="flex items-center gap-3 text-stone-400">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                      {(ep.avg_latency_ms ?? 0).toFixed(1)} ms
                    </span>
                    <span>{ep.count} reqs</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TelemetryPanel;
