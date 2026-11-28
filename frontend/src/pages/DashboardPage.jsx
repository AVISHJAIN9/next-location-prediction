import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../services/api';
import { wiretapBus } from '../services/wiretap';
import { useToast } from '../context/ToastContext';
import KpiCards from '../components/dashboard/KpiCards';
import ModelComparisonCharts from '../components/dashboard/ModelComparisonCharts';
import AbTestingPanel from '../components/dashboard/AbTestingPanel';
import TelemetryPanel from '../components/dashboard/TelemetryPanel';
import ModelOpsPanel from '../components/dashboard/ModelOpsPanel';
import DriftErrorPanel from '../components/dashboard/DriftErrorPanel';
import LiveArchitectureTopology from '../components/dashboard/LiveArchitectureTopology';
import SkeletonLoader from '../components/common/SkeletonLoader';
import ErrorBanner from '../components/common/ErrorBanner';
import {
  BarChart3,
  GitCompare,
  Activity,
  Cpu,
  RefreshCw,
  Layers,
  Sparkles,
  ShieldAlert,
  Download,
} from 'lucide-react';

const TABS = [
  {
    id: 'benchmarks',
    label: 'Model Benchmarks & A/B Testing',
    shortLabel: 'Benchmarks & A/B',
    icon: BarChart3,
    color: 'text-emerald-500',
  },
  {
    id: 'telemetry',
    label: 'System Telemetry (<300ms SLA)',
    shortLabel: 'Live Telemetry',
    icon: Activity,
    color: 'text-cyan-500',
  },
  {
    id: 'ops',
    label: 'Model Ops & Batch Runner',
    shortLabel: 'Model Ops & Batch',
    icon: Cpu,
    color: 'text-amber-500',
  },
  {
    id: 'drift',
    label: 'Data Drift & Error Analysis',
    shortLabel: 'Drift & Errors',
    icon: ShieldAlert,
    color: 'text-rose-500',
  },
];

// Module-level in-memory cache for fast warm route transitions (<50ms)
let _cachedDashboardMetrics = null;
let _cachedDashboardTelemetry = null;

export const DashboardPage = () => {
  const { addToast } = useToast();

  const [loading, setLoading] = useState(() => !_cachedDashboardMetrics);
  const [error, setError] = useState(null);
  const [metrics, setMetrics] = useState(() => _cachedDashboardMetrics);
  const [telemetry, setTelemetry] = useState(() => _cachedDashboardTelemetry);

  // Active view tab: 'benchmarks' | 'telemetry' | 'ops' | 'drift'
  const [activeTab, setActiveTab] = useState('benchmarks');
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleExportTelemetryReport = async () => {
    try {
      setExporting(true);
      const [driftRes, errorRes] = await Promise.allSettled([
        api.getDrift().catch(() => null),
        api.getErrorAnalysis().catch(() => null),
      ]);

      const report = {
        metadata: {
          timestamp: new Date().toISOString(),
          platform: 'GeoPulse Spatial Telemetry & Architecture Platform',
          version: '2.0.0',
          environment: 'Localhost Full-Stack ML (FastAPI + React 18 WebGL)',
          sla_budget_ms: 300,
        },
        metrics: metrics || {},
        telemetry: telemetry || {},
        drift_analysis: driftRes.status === 'fulfilled' ? driftRes.value : null,
        error_analysis: errorRes.status === 'fulfilled' ? errorRes.value : null,
        wiretap_sample: wiretapBus.getRecords().slice(0, 30),
      };

      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `geopulse-telemetry-report-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      addToast('Telemetry report downloaded (.json)', 'success');
    } catch (err) {
      addToast(`Export failed: ${err.message}`, 'error');
    } finally {
      setExporting(false);
    }
  };

  const activeControllerRef = useRef(null);

  const fetchDashboardData = useCallback(async (isSilent = false) => {
    if (activeControllerRef.current) {
      activeControllerRef.current.abort();
    }
    const controller = new AbortController();
    activeControllerRef.current = controller;

    try {
      if (!isSilent) setLoading(true);
      setError(null);
      const [m, t] = await Promise.all([
        api.getMetrics({ signal: controller.signal }),
        api.getTelemetry({ signal: controller.signal }),
      ]);
      _cachedDashboardMetrics = m;
      _cachedDashboardTelemetry = t;
      setMetrics(m);
      setTelemetry(t);
    } catch (err) {
      if (err.name !== 'AbortError' && !err.isAborted) {
        setError(err.message || 'Failed to load dashboard metrics.');
        addToast(`Telemetry error: ${err.message}`, 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchDashboardData(Boolean(_cachedDashboardMetrics));
    return () => {
      if (activeControllerRef.current) {
        activeControllerRef.current.abort();
      }
    };
  }, [fetchDashboardData]);

  // Global auto-refresh interval when enabled - pause when tab is hidden
  useEffect(() => {
    let timer = null;
    if (autoRefresh) {
      timer = setInterval(() => {
        if (!document.hidden) {
          fetchDashboardData(true);
        }
      }, 5000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [autoRefresh, fetchDashboardData]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Editorial Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-black/[0.08] dark:border-white/[0.08] pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-emerald-600 dark:text-emerald-400 mb-1.5">
            <Activity className="w-3.5 h-3.5" />
            <span>Mission-Control Telemetry & Model Ops</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-stone-900 dark:text-stone-100 tracking-tight">
            Model Benchmarks & Observability
          </h1>
          <p className="text-xs sm:text-sm font-sans text-stone-500 dark:text-stone-400 mt-1 max-w-2xl leading-relaxed">
            Offline Top-K accuracy comparisons, live deterministic A/B traffic routing, in-memory cache diagnostics, and &lt;300ms SLA ring buffer monitoring.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {/* Auto-Refresh Toggle */}
          <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-100 dark:bg-stone-900 text-xs font-mono text-stone-600 dark:text-stone-300 cursor-pointer select-none">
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

          {/* Export Telemetry Report Button */}
          <button
            onClick={handleExportTelemetryReport}
            disabled={exporting || loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-100 dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 text-xs font-mono font-medium transition-all shadow-2xs"
            title="Export comprehensive JSON Telemetry & Architecture Snapshot"
          >
            <Download className={`w-3.5 h-3.5 text-cyan-500 ${exporting ? 'animate-bounce' : ''}`} />
            <span className="hidden md:inline">{exporting ? 'Exporting...' : 'Export JSON'}</span>
          </button>

          <button
            onClick={() => fetchDashboardData(false)}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-mono font-bold bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 hover:bg-stone-800 dark:hover:bg-white transition-all disabled:opacity-50 shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Error state */}
      {error && <ErrorBanner message={error} onRetry={() => fetchDashboardData(false)} />}

      {/* KPI Overview Strip (Always visible at top) */}
      {loading && !metrics ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <SkeletonLoader variant="card" count={5} />
        </div>
      ) : (
        <KpiCards metrics={metrics} telemetry={telemetry} />
      )}

      {/* Live Pulsing Architecture Topology & Latency Budget */}
      <LiveArchitectureTopology telemetry={telemetry} metrics={metrics} />

      {/* Segmented Tab Navigation Pill Bar with Framer Motion layoutId */}
      <div className="flex rounded-2xl p-1 glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm w-full sm:w-fit overflow-x-auto text-xs font-mono">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex items-center justify-center gap-2 px-4 py-2 rounded-xl transition-colors whitespace-nowrap ${
                isActive
                  ? 'text-stone-900 dark:text-stone-100 font-bold'
                  : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="dashboardTabPill"
                  className="absolute inset-0 bg-white dark:bg-stone-800 rounded-xl shadow-xs border border-black/[0.04] dark:border-white/[0.06] -z-10"
                  transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                />
              )}
              <Icon className={`w-3.5 h-3.5 ${tab.color}`} />
              <span className="hidden md:inline">{tab.label}</span>
              <span className="md:hidden">{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content Panes */}
      <div className="space-y-6">
        <AnimatePresence mode="wait">
          {activeTab === 'benchmarks' && (
            <motion.div
              key="tab-benchmarks"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-6"
            >
              {/* Model Comparison Charts & Benchmark Table */}
              <ModelComparisonCharts models={metrics?.models || []} />

              {/* Live A/B Experimentation Panel */}
              <AbTestingPanel
                abSummary={metrics?.ab_summary || []}
                abTestingEnabled={metrics?.ab_testing_enabled}
                activeModelVersion={metrics?.active_model_version}
                onRefresh={() => fetchDashboardData(true)}
              />
            </motion.div>
          )}

          {activeTab === 'telemetry' && (
            <motion.div
              key="tab-telemetry"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              <TelemetryPanel
                telemetry={telemetry}
                onRefresh={() => fetchDashboardData(true)}
                loading={loading}
              />
            </motion.div>
          )}

          {activeTab === 'ops' && (
            <motion.div
              key="tab-ops"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              <ModelOpsPanel onRefreshMetrics={() => fetchDashboardData(true)} />
            </motion.div>
          )}

          {activeTab === 'drift' && (
            <motion.div
              key="tab-drift"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              <DriftErrorPanel />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default DashboardPage;
