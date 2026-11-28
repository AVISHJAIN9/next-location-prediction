import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import { analyzeMobilityData, createColdStartAnalytics } from '../utils/mobilityAnalytics';
import CircadianHeatmap from '../components/insights/CircadianHeatmap';
import TransitionFlowGraph from '../components/insights/TransitionFlowGraph';
import MobilityDnaProfile from '../components/insights/MobilityDnaProfile';
import SkeletonLoader from '../components/common/SkeletonLoader';
import EmptyState from '../components/common/EmptyState';
import ErrorBanner from '../components/common/ErrorBanner';
import {
  Dna,
  RefreshCw,
  Sparkles,
  UserCheck,
  Calendar,
  Layers,
  ArrowRight,
} from 'lucide-react';

export const InsightsPage = () => {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [analytics, setAnalytics] = useState(() => createColdStartAnalytics());

  const loadMobilityData = async () => {
    if (!user?.id) return;
    try {
      setLoading(true);
      setError(null);
      const res = await api.getHistory(user.id, { limit: 1000 });
      const checkins = res.checkins || res.check_ins || [];

      const computed = analyzeMobilityData(checkins);
      setAnalytics(computed);
    } catch (err) {
      setError(err.message || 'Could not load mobility history.');
      addToast(`Analytics load error: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMobilityData();
  }, [user?.id]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      transition={{ duration: 0.2 }}
      className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto"
    >
      {/* Editorial Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.08] dark:border-white/[0.08]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-mono text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Dna className="w-3 h-3" />
              Behavioral Telemetry
            </span>
            <span className="text-xs font-mono text-stone-500">|</span>
            <span className="text-xs font-mono text-stone-400">
              {analytics.totalCheckins} Verified Visits
            </span>
          </div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-stone-900 dark:text-stone-100 tracking-tight">
            Mobility DNA Studio
          </h1>
          <p className="text-xs font-mono text-stone-600 dark:text-stone-400 mt-1 max-w-2xl">
            Circadian rhythm decomposition, Shannon entropy predictability, and consecutive
            Markovian origin-destination transition flows for active persona{' '}
            <strong className="text-stone-200">{user?.name || 'Active User'}</strong>.
          </p>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={loadMobilityData}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-bold glass-hud border border-white/[0.08] hover:bg-white/[0.06] text-stone-300 transition-all shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-compute DNA</span>
          </button>
        </div>
      </div>

      {error ? (
        <ErrorBanner message={error} onRetry={loadMobilityData} />
      ) : loading ? (
        <div className="space-y-4">
          <SkeletonLoader variant="card" className="h-44 w-full" />
          <SkeletonLoader variant="card" className="h-64 w-full" />
          <SkeletonLoader variant="card" className="h-64 w-full" />
        </div>
      ) : analytics.totalCheckins === 0 ? (
        <EmptyState
          icon={Dna}
          title="Cold-Start Persona (No Check-ins Recorded)"
          subtitle={`Mobility DNA analytics requires at least 3 historical visits. Switch to Aarav, Maya, or Rohan using the Demo Persona switcher in the top navigation bar to inspect live circadian graphs.`}
          actionLabel="Re-check History"
          onAction={loadMobilityData}
        />
      ) : (
        <>
          {/* Section 1: Mobility DNA Profile, Predictability Ring, Gyration Radius & Hourly Curves */}
          <section>
            <MobilityDnaProfile analytics={analytics} />
          </section>

          {/* Section 2: 7x24 Circadian Activity Matrix with 3D Simulation Cross-Link */}
          <section>
            <CircadianHeatmap
              circadianMatrix={analytics.circadianMatrix}
              maxCellCount={analytics.maxCellCount}
            />
          </section>

          {/* Section 3: Interactive SVG Transition Ribbons (Origin -> Destination Flows) */}
          <section>
            <TransitionFlowGraph
              topPlaceFlows={analytics.topPlaceFlows}
              topCategoryFlows={analytics.topCategoryFlows}
            />
          </section>
        </>
      )}
    </motion.div>
  );
};

export default InsightsPage;
