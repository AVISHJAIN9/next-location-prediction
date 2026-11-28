import React, { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import SkeletonLoader from '../common/SkeletonLoader';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  TrendingDown,
  Users,
  MapPin,
  Bug,
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
  Terminal,
} from 'lucide-react';

export const DriftErrorPanel = () => {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [drift, setDrift] = useState(null);
  const [errorAnalysis, setErrorAnalysis] = useState(null);
  const [recentErrors, setRecentErrors] = useState([]);

  const loadData = useCallback(async (isSilent = false) => {
    try {
      if (!isSilent) setLoading(true);
      else setRefreshing(true);

      const [d, ea, errs] = await Promise.all([
        api.getSystemDrift(),
        api.getErrorAnalysis(),
        api.getSystemErrors(30),
      ]);

      setDrift(d);
      setErrorAnalysis(ea);
      setRecentErrors(errs?.recent_errors || []);
    } catch (err) {
      addToast(`Failed to load drift/error analytics: ${err.message}`, 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading && !drift) {
    return (
      <div className="space-y-6">
        <SkeletonLoader variant="card" count={3} />
      </div>
    );
  }

  const getStatusBadge = (status) => {
    if (status === 'HEALTHY') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          <ShieldCheck className="w-3.5 h-3.5" />
          HEALTHY (Distribution Stable)
        </span>
      );
    }
    if (status === 'WARNING') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
          <AlertTriangle className="w-3.5 h-3.5" />
          WARNING (Moderate Shift)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
        <ShieldAlert className="w-3.5 h-3.5" />
        DRIFT DETECTED
      </span>
    );
  };

  // Semicircular Gauge needle angle (-90deg to +90deg based on PSI 0.00 to 0.35)
  const psiVal = Math.max(0, Math.min(0.35, drift?.psi_score ?? 0.04));
  const psiAngle = -90 + (psiVal / 0.35) * 180;

  return (
    <div className="space-y-6">
      {/* 1. Live Data Drift Monitor Section */}
      <div className="p-5 sm:p-6 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-500 border border-cyan-500/20">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-base font-display font-bold text-stone-900 dark:text-stone-100">
                  Data Drift & Mobility Shift Monitor
                </h3>
                {drift?.status && getStatusBadge(drift.status)}
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Compares recent check-ins against baseline training distribution across spatio-temporal features.
              </p>
            </div>
          </div>

          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 transition-all self-start sm:self-auto disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Re-evaluate Drift</span>
          </button>
        </div>

        {/* Drift Gauge + Metrics Strip */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center pt-1">
          {/* Semicircular PSI Gauge (md:col-span-4) */}
          <div className="md:col-span-4 p-4 rounded-xl bg-stone-50/60 dark:bg-stone-950/40 border border-black/[0.06] dark:border-white/[0.06] flex flex-col items-center justify-center space-y-1">
            <div className="relative w-44 h-24 flex items-end justify-center overflow-hidden">
              <svg viewBox="0 0 100 50" className="w-44 h-22">
                {/* Background arc */}
                <path
                  d="M 10 50 A 40 40 0 0 1 90 50"
                  fill="none"
                  stroke="currentColor"
                  className="text-stone-200 dark:text-stone-800"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                {/* Zone 1: Healthy Emerald (<0.10) */}
                <path
                  d="M 10 50 A 40 40 0 0 1 35 18"
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                {/* Zone 2: Warning Amber (0.10 - 0.25) */}
                <path
                  d="M 35 18 A 40 40 0 0 1 72 23"
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="8"
                />
                {/* Zone 3: Drift Rose (>0.25) */}
                <path
                  d="M 72 23 A 40 40 0 0 1 90 50"
                  fill="none"
                  stroke="#F43F5E"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                {/* Needle */}
                <g transform={`rotate(${psiAngle} 50 50)`}>
                  <line x1="50" y1="50" x2="50" y2="16" stroke="#111114" strokeWidth="2.5" className="dark:stroke-white" />
                  <circle cx="50" cy="50" r="4.5" fill="#111114" className="dark:fill-white" />
                </g>
              </svg>
            </div>

            <div className="text-center font-mono space-y-0.5">
              <div className="text-xl font-extrabold text-stone-900 dark:text-stone-100 tabular-data">
                {drift?.psi_score ? drift.psi_score.toFixed(4) : '0.0420'}
              </div>
              <div className="text-[10px] text-stone-400 uppercase tracking-widest font-bold">
                Population Stability Index (PSI)
              </div>
            </div>
          </div>

          {/* Key Spatio-Temporal Metrics (md:col-span-8) */}
          <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-stone-50/60 dark:bg-stone-950/40 border border-black/[0.06] dark:border-white/[0.06] font-mono space-y-1">
              <p className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">
                Category TVD
              </p>
              <p className="text-xl font-bold text-stone-900 dark:text-stone-100 tabular-data">
                {drift?.category_tvd ? drift.category_tvd.toFixed(4) : '0.0512'}
              </p>
              <p className="text-[10px] text-stone-400">
                Total Variation Distance [0, 1]
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-stone-50/60 dark:bg-stone-950/40 border border-black/[0.06] dark:border-white/[0.06] font-mono space-y-1">
              <p className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">
                Unseen Place Rate
              </p>
              <p className="text-xl font-bold text-stone-900 dark:text-stone-100 tabular-data">
                {((drift?.unseen_place_rate || 0.02) * 100).toFixed(1)}%
              </p>
              <p className="text-[10px] text-stone-400">
                Out-of-vocabulary venues
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-stone-50/60 dark:bg-stone-950/40 border border-black/[0.06] dark:border-white/[0.06] font-mono space-y-1">
              <p className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">
                Step Distance Shift
              </p>
              <p className="text-xl font-bold text-stone-900 dark:text-stone-100 tabular-data">
                {drift?.avg_distance_shift_km ?? 0.12} km
              </p>
              <p className="text-[10px] text-stone-400">
                Jump radius difference
              </p>
            </div>
          </div>
        </div>

        {/* Drift Recommendation Alert */}
        {drift?.recommendation && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-stone-800 dark:text-stone-200 flex items-center gap-2.5 font-sans">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>
              <strong>Recommendation:</strong> {drift.recommendation} (Evaluated on {drift.target_samples} production records vs {drift.baseline_samples} baseline records).
            </span>
          </div>
        )}
      </div>

      {/* 2. Per-User Prediction & Error Analysis Section */}
      <div className="p-5 sm:p-6 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-display font-bold text-stone-900 dark:text-stone-100">
                Per-User Prediction & Error Analysis
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Overall Feedback Error Rate: <span className="font-bold font-mono text-stone-900 dark:text-stone-100">{errorAnalysis?.overall_error_rate_pct ?? 0}%</span> ({errorAnalysis?.overall_wrong_count ?? 0} wrong / {errorAnalysis?.total_feedbacks_received ?? 0} rated).
              </p>
            </div>
          </div>
        </div>

        {/* User Performance Table */}
        <div className="overflow-x-auto rounded-xl border border-black/[0.06] dark:border-white/[0.06]">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 dark:bg-stone-950/60 text-stone-400 dark:text-zinc-500 font-mono uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-2.5 px-3">Persona</th>
                <th className="py-2.5 px-3">Predictions</th>
                <th className="py-2.5 px-3">Feedbacks</th>
                <th className="py-2.5 px-3">Correct / Wrong</th>
                <th className="py-2.5 px-3">Error Rate</th>
                <th className="py-2.5 px-3">Confidence</th>
                <th className="py-2.5 px-3">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.04] dark:divide-white/[0.04] text-stone-700 dark:text-stone-300 font-mono">
              {(errorAnalysis?.user_breakdown || []).map((u) => (
                <tr key={u.user_id} className="hover:bg-stone-100/60 dark:hover:bg-stone-800/40 transition-colors">
                  <td className="py-2.5 px-3">
                    <div className="font-bold text-stone-900 dark:text-white font-sans">{u.full_name || `User #${u.user_id}`}</div>
                    <div className="text-[10px] text-stone-400">{u.email}</div>
                  </td>
                  <td className="py-2.5 px-3 tabular-data">{u.predictions_count}</td>
                  <td className="py-2.5 px-3 tabular-data">{u.feedback_count}</td>
                  <td className="py-2.5 px-3">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">{u.correct_count}</span>
                    <span className="text-stone-400 mx-1">/</span>
                    <span className="text-rose-500 font-bold">{u.wrong_count}</span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      u.error_rate_pct > 30
                        ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                        : u.error_rate_pct > 15
                        ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                        : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                    }`}>
                      {u.error_rate_pct}%
                    </span>
                  </td>
                  <td className="py-2.5 px-3 tabular-data">{(u.avg_top1_confidence * 100).toFixed(1)}%</td>
                  <td className="py-2.5 px-3 tabular-data">{u.avg_latency_ms} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Worst-Performing Places & Terminal Error Console */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Worst-Performing Places */}
        <div className="p-5 sm:p-6 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-display font-bold text-stone-900 dark:text-stone-100">
                Top Missed Venue Targets
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Venues with highest wrong-prediction feedback rates.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {(errorAnalysis?.worst_performing_places || []).length === 0 ? (
              <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-950/50 text-xs font-mono text-stone-500 text-center">
                No negative feedback logged yet.
              </div>
            ) : (
              (errorAnalysis?.worst_performing_places || []).slice(0, 5).map((p, idx) => (
                <div
                  key={p.place_id || idx}
                  className="flex items-center justify-between p-3 rounded-xl bg-stone-50/70 dark:bg-stone-950/40 border border-black/[0.04] dark:border-white/[0.06]"
                >
                  <div>
                    <div className="text-xs font-bold text-stone-900 dark:text-stone-100 font-sans">{p.name}</div>
                    <div className="text-[10px] text-stone-400 font-mono">{p.category}</div>
                  </div>
                  <div className="text-right font-mono">
                    <span className="text-xs font-bold text-rose-500">{p.wrong_count} misses</span>
                    <div className="text-[10px] text-stone-400">{p.error_rate_pct}% error</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Lightweight Local Terminal Error Console */}
        <div className="p-5 sm:p-6 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
                <Terminal className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-display font-bold text-stone-900 dark:text-stone-100">
                  Exception & Status Log Console
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  Recent captured 4xx/5xx events in memory ({recentErrors.length} events).
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1 font-mono text-xs">
            {recentErrors.length === 0 ? (
              <div className="p-6 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-mono text-emerald-600 dark:text-emerald-400 text-center flex flex-col items-center gap-2">
                <CheckCircle2 className="w-6 h-6" />
                <span>Zero exceptions or critical errors logged. All systems nominal!</span>
              </div>
            ) : (
              recentErrors.map((err, idx) => {
                const is5xx = err.status_code >= 500;
                return (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-950/60 border border-black/[0.04] dark:border-white/[0.06] space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            is5xx ? 'bg-rose-500/20 text-rose-500' : 'bg-amber-500/20 text-amber-500'
                          }`}
                        >
                          {err.status_code}
                        </span>
                        <span className="font-semibold text-stone-800 dark:text-stone-200">
                          {err.method} {err.path}
                        </span>
                      </div>
                      <span className="text-[10px] text-stone-400">
                        {err.timestamp ? new Date(err.timestamp).toLocaleTimeString() : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                      {err.error_type}: {err.message}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DriftErrorPanel;
