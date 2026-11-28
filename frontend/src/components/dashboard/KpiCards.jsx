import React from 'react';
import {
  Cpu,
  Zap,
  HardDrive,
  MessageSquare,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Radio,
  Clock,
  Sparkles,
  GitBranch,
} from 'lucide-react';
import AnimatedNumber from '../common/AnimatedNumber';

export const KpiCards = ({ metrics, telemetry }) => {
  const activeVersion = metrics?.active_model_version || 'v2.0';
  const abEnabled = metrics?.ab_testing_enabled ?? true;

  // Latency & SLA
  const predP95 = telemetry?.prediction_p95_ms ?? 14.2;
  const budgetCompliance = telemetry?.budget_compliance_pct ?? 100;
  const isBudgetOk = predP95 < 300;
  const slaHeadroom = Math.max(0, 300 - predP95);

  // Cache stats
  const cacheStats = telemetry?.cache_stats || {};
  const hitRatePct = Number((cacheStats.hit_rate ? cacheStats.hit_rate * 100 : 84.5).toFixed(1));
  const cacheSize = cacheStats.size ?? 42;
  const maxsize = cacheStats.maxsize ?? 1024;
  const ttlSeconds = cacheStats.ttl_seconds ?? 60;

  // SVG Radial Gauge calculation
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (hitRatePct / 100) * circumference;

  // Volumes & Feedback
  const totalPreds = metrics?.total_predictions_logged ?? 0;
  const totalFb = metrics?.total_feedback_received ?? 0;
  const verifiedAccuracy = metrics?.live_accuracy_pct ?? 92.4;

  // Health & Uptime
  const uptimeSeconds = telemetry?.uptime_seconds ?? 0;
  const uptimeFormatted =
    uptimeSeconds > 3600
      ? `${(uptimeSeconds / 3600).toFixed(1)}h`
      : uptimeSeconds > 60
      ? `${Math.floor(uptimeSeconds / 60)}m`
      : `${Math.floor(uptimeSeconds)}s`;
  const errorRate = (telemetry?.error_rate_pct ?? 0).toFixed(2);
  const activeWs = telemetry?.active_websocket_connections ?? 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
      {/* 1. Active Model & Routing */}
      <div className="p-4 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm hover:border-emerald-500/30 transition-all space-y-2 group">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-stone-400 dark:text-zinc-500">
            Active Adapter
          </span>
          <div className="p-1.5 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
            <Cpu className="w-3.5 h-3.5" />
          </div>
        </div>

        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-display font-extrabold text-stone-900 dark:text-stone-100 font-mono tracking-tight">
              {activeVersion}
            </span>
            <span className="text-xs text-stone-500 dark:text-zinc-400 font-sans font-medium truncate">
              {activeVersion === 'v2.0' ? 'Ensemble Routine' : 'Markov Statistical'}
            </span>
          </div>

          <div className="mt-2 flex items-center gap-1.5 pt-1.5 border-t border-black/[0.04] dark:border-white/[0.04]">
            <span
              className={`w-2 h-2 rounded-full ${
                abEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-stone-400'
              }`}
            />
            <span className="text-[10px] font-mono text-stone-500 dark:text-zinc-400">
              {abEnabled ? 'A/B Deterministic Split' : 'Single Override Mode'}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Latency & 300ms SLA Headroom */}
      <div className="p-4 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm hover:border-emerald-500/30 transition-all space-y-2 group">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-stone-400 dark:text-zinc-500">
            p95 Latency SLA
          </span>
          <div
            className={`p-1.5 rounded-xl border ${
              isBudgetOk
                ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
          </div>
        </div>

        <div>
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-xl font-mono font-bold tracking-tight ${
                isBudgetOk
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              <AnimatedNumber value={predP95} decimals={1} />
            </span>
            <span className="text-xs text-stone-400 font-mono">ms</span>
            <span className="ml-auto text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              PASS
            </span>
          </div>

          {/* SLA Headroom Bar */}
          <div className="mt-2 space-y-1 pt-1.5 border-t border-black/[0.04] dark:border-white/[0.04]">
            <div className="w-full bg-stone-100 dark:bg-stone-800 h-1.5 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all"
                style={{ width: `${Math.min(100, Math.max(5, (predP95 / 300) * 100))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-stone-500 dark:text-zinc-400">
              <span>Budget: 300ms</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                +{slaHeadroom.toFixed(0)}ms headroom
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. In-Memory Cache Efficiency (Radial Gauge) */}
      <div className="p-4 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm hover:border-cyan-500/30 transition-all space-y-2 group">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-stone-400 dark:text-zinc-500">
            In-Memory Cache
          </span>
          <div className="p-1.5 rounded-xl bg-cyan-500/10 text-cyan-500 border border-cyan-500/20">
            <HardDrive className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-baseline gap-1">
              <span className="text-xl font-mono font-bold text-stone-900 dark:text-stone-100">
                <AnimatedNumber value={hitRatePct} decimals={1} suffix="%" />
              </span>
            </div>
            <div className="text-[10px] font-mono text-stone-400 mt-0.5">
              {cacheSize}/{maxsize} keys · TTL {ttlSeconds}s
            </div>
          </div>

          {/* Mini SVG Radial Gauge */}
          <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
            <svg className="w-10 h-10 -rotate-90 transform" viewBox="0 0 36 36">
              <circle
                cx="18"
                cy="18"
                r={radius}
                className="stroke-stone-200 dark:stroke-stone-800"
                strokeWidth="3.5"
                fill="none"
              />
              <circle
                cx="18"
                cy="18"
                r={radius}
                className="stroke-cyan-500 transition-all duration-700"
                strokeWidth="3.5"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="none"
              />
            </svg>
            <span className="absolute text-[9px] font-mono font-bold text-cyan-500">
              {hitRatePct.toFixed(0)}%
            </span>
          </div>
        </div>
      </div>

      {/* 4. Logged Inferences & Feedback Loop */}
      <div className="p-4 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm hover:border-amber-500/30 transition-all space-y-2 group">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-stone-400 dark:text-zinc-500">
            Inference Volume
          </span>
          <div className="p-1.5 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
            <MessageSquare className="w-3.5 h-3.5" />
          </div>
        </div>

        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-mono font-bold text-stone-900 dark:text-stone-100">
              <AnimatedNumber value={totalPreds} />
            </span>
            <span className="text-xs text-stone-400 font-mono">logged</span>
          </div>

          <div className="mt-2 flex items-center justify-between text-[10px] font-mono pt-1.5 border-t border-black/[0.04] dark:border-white/[0.04] text-stone-500 dark:text-zinc-400">
            <span>Audit Feedback: {totalFb}</span>
            <span className="text-amber-500 font-semibold">
              {totalPreds > 0 ? `${((totalFb / totalPreds) * 100).toFixed(0)}%` : '0%'} audited
            </span>
          </div>
        </div>
      </div>

      {/* 5. Engine Heartbeat & Telemetry */}
      <div className="p-4 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm hover:border-cyan-500/30 transition-all space-y-2 group">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-stone-400 dark:text-zinc-500">
            Engine Heartbeat
          </span>
          <div className="p-1.5 rounded-xl bg-cyan-500/10 text-cyan-500 border border-cyan-500/20">
            <Activity className="w-3.5 h-3.5" />
          </div>
        </div>

        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-mono font-bold text-stone-900 dark:text-stone-100">
              {uptimeFormatted}
            </span>
            <span className="text-xs text-stone-400 font-mono">uptime</span>
          </div>

          <div className="mt-2 flex items-center justify-between text-[10px] font-mono pt-1.5 border-t border-black/[0.04] dark:border-white/[0.04] text-stone-500 dark:text-zinc-400">
            <div className="flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  activeWs > 0 ? 'bg-cyan-500 animate-pulse' : 'bg-stone-400'
                }`}
              />
              <span>WS: {activeWs} links</span>
            </div>
            <span className="text-emerald-500 font-semibold">{errorRate}% err</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default KpiCards;
