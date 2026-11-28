import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import {
  ShieldCheck,
  ShieldAlert,
  Database,
  Lock,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Download,
  Layers,
  Cpu,
  ArrowRight,
  HardDrive,
  Eye,
  EyeOff,
  Sparkles,
  Server,
  CloudOff,
  Radio,
  Clock,
  Compass,
  X,
  RefreshCw,
} from 'lucide-react';

export const PrivacyConsentPage = () => {
  const { user, consent, updateConsent, refreshProfile, logout } = useAuth();
  const { addToast } = useToast();

  const [locationAllowed, setLocationAllowed] = useState(
    consent?.location_tracking_allowed ?? false
  );
  const [analyticsAllowed, setAnalyticsAllowed] = useState(
    consent?.analytics_allowed ?? true
  );
  const [savingConsent, setSavingConsent] = useState(false);
  const [historyTotal, setHistoryTotal] = useState(null);
  const [loadingStats, setLoadingStats] = useState(false);

  // Danger Zone Modal state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [deleteAccountToo, setDeleteAccountToo] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletionSummary, setDeletionSummary] = useState(null);

  // Anonymization preview tab
  const [activePreviewTab, setActivePreviewTab] = useState('anonymized'); // 'raw' | 'anonymized'

  // Fetch live footprint stats
  const fetchFootprintStats = useCallback(async () => {
    if (!user?.id) return;
    try {
      setLoadingStats(true);
      const res = await api.getHistory(user.id, { limit: 1 });
      if (res && typeof res.total === 'number') {
        setHistoryTotal(res.total);
      }
    } catch {
      // Non-critical metric fetch
    } finally {
      setLoadingStats(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (consent) {
      setLocationAllowed(consent.location_tracking_allowed);
      setAnalyticsAllowed(consent.analytics_allowed);
    }
  }, [consent]);

  useEffect(() => {
    fetchFootprintStats();
  }, [fetchFootprintStats]);

  const handleSaveConsent = async () => {
    try {
      setSavingConsent(true);
      await updateConsent({
        location_tracking_allowed: locationAllowed,
        analytics_allowed: analyticsAllowed,
      });
      addToast('Privacy consent settings successfully updated in local SQLite WAL!', 'success');
    } catch (err) {
      addToast(`Failed to update consent: ${err.message}`, 'error');
    } finally {
      setSavingConsent(false);
    }
  };

  const handleExecuteDeletion = async () => {
    if (deleteConfirmationText.trim().toUpperCase() !== 'DELETE') {
      addToast('Please type DELETE to confirm data erasure.', 'warning');
      return;
    }

    try {
      setDeleting(true);
      const res = await api.deleteMyData({ delete_account: deleteAccountToo });
      setDeletionSummary(res);
      addToast(res.message || 'Personal footprint purged from local database.', 'success');
      setShowDeleteModal(false);
      setDeleteConfirmationText('');
      setHistoryTotal(0);

      if (deleteAccountToo) {
        setTimeout(() => {
          logout();
        }, 2200);
      } else {
        await refreshProfile();
      }
    } catch (err) {
      addToast(`Deletion failed: ${err.message}`, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadSanitizedCsv = () => {
    if (!user?.id) return;
    const url = api.getHistoryExportUrl(user.id, { anonymize: true });
    window.open(url, '_blank');
    addToast('Sanitized CSV download initiated.', 'info');
  };

  const formattedUpdatedAt = consent?.updated_at
    ? new Date(consent.updated_at).toISOString().replace('T', ' ').substring(0, 19) + ' UTC'
    : 'Not yet recorded';

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-12">
      {/* Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-black/[0.08] dark:border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-emerald-600 dark:text-emerald-400 mb-2">
            <ShieldCheck className="w-4 h-4" />
            <span>Local Governance & Sovereign Privacy</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-stone-900 dark:text-stone-100 tracking-tight">
            Privacy & Local Data Vault
          </h1>
          <p className="text-sm font-sans text-stone-600 dark:text-stone-400 mt-1 max-w-2xl leading-relaxed">
            Architected under the India Digital Personal Data Protection (DPDP) Act 2023 & GDPR sovereign principles. 
            All trajectories, embeddings, and Markov transitions are held exclusively on your localhost machine.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300">
            <Server className="w-3.5 h-3.5 text-emerald-500" />
            <span>SQLite WAL: next_location.db</span>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300">
            <CloudOff className="w-3.5 h-3.5 text-cyan-500" />
            <span>0 Cloud Exfiltration</span>
          </div>
        </div>
      </div>

      {/* Deletion Receipt Banner (if purged) */}
      <AnimatePresence>
        {deletionSummary && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-stone-900 dark:text-stone-100"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 font-display font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Right to be Forgotten Executed Successfully</span>
                </div>
                <p className="text-xs font-sans text-stone-600 dark:text-stone-300">
                  All personal check-ins, sessions, Markov transitions, and feature store vectors for User #{deletionSummary.user_id} were permanently pruned from SQLite.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2">
                  <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-mono">
                    <span className="text-stone-500 dark:text-stone-400 block text-[10px]">Check-ins</span>
                    <strong className="text-emerald-600 dark:text-emerald-400">{deletionSummary.records_deleted?.check_ins ?? 0} rows</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-mono">
                    <span className="text-stone-500 dark:text-stone-400 block text-[10px]">Sessions</span>
                    <strong className="text-emerald-600 dark:text-emerald-400">{deletionSummary.records_deleted?.sessions ?? 0} rows</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-mono">
                    <span className="text-stone-500 dark:text-stone-400 block text-[10px]">Prediction Logs</span>
                    <strong className="text-emerald-600 dark:text-emerald-400">{deletionSummary.records_deleted?.predictions_log ?? 0} rows</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-mono">
                    <span className="text-stone-500 dark:text-stone-400 block text-[10px]">Feedback</span>
                    <strong className="text-emerald-600 dark:text-emerald-400">{deletionSummary.records_deleted?.feedback ?? 0} rows</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-mono">
                    <span className="text-stone-500 dark:text-stone-400 block text-[10px]">Feature Store</span>
                    <strong className="text-emerald-600 dark:text-emerald-400">{deletionSummary.records_deleted?.feature_store ?? 0} rows</strong>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setDeletionSummary(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 transition-colors"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Visual Local Data Pipeline Strip */}
      <div className="bg-stone-50/70 dark:bg-stone-900/50 rounded-2xl border border-black/[0.08] dark:border-white/[0.08] p-5 sm:p-6 backdrop-blur-md">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-emerald-500 animate-pulse" />
            <h2 className="text-xs font-mono uppercase tracking-wider text-stone-700 dark:text-stone-300 font-semibold">
              Local Data Flow Pipeline Architecture
            </h2>
          </div>
          <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
            Zero-Egress Boundary Active
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 relative">
          {/* Stage 1 */}
          <div className="relative p-4 rounded-xl bg-white dark:bg-stone-950 border border-black/[0.06] dark:border-white/[0.08] space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-stone-400 uppercase tracking-widest">Stage 01</span>
              <Compass className="w-3.5 h-3.5 text-emerald-500" />
            </div>
            <div className="font-display font-semibold text-xs text-stone-900 dark:text-stone-100">
              Browser Check-in
            </div>
            <p className="text-[11px] font-sans text-stone-500 dark:text-stone-400 leading-relaxed">
              Client coordinates sampled via W3C Geolocation or interactive Bengaluru map click. Stored in browser memory.
            </p>
            <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 pt-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              WGS84 lat/lon
            </div>
          </div>

          {/* Stage 2 */}
          <div className="relative p-4 rounded-xl bg-white dark:bg-stone-950 border border-black/[0.06] dark:border-white/[0.08] space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-stone-400 uppercase tracking-widest">Stage 02</span>
              <Layers className="w-3.5 h-3.5 text-cyan-500" />
            </div>
            <div className="font-display font-semibold text-xs text-stone-900 dark:text-stone-100">
              H3 Res-8 Quantizer
            </div>
            <p className="text-[11px] font-sans text-stone-500 dark:text-stone-400 leading-relaxed">
              Coordinates hashed into 460m hexagonal cells with 3-decimal lat/lon truncation (~110m) to mask exact residency.
            </p>
            <div className="text-[10px] font-mono text-cyan-600 dark:text-cyan-400 pt-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-500" />
              Uber H3 Resolution 8
            </div>
          </div>

          {/* Stage 3 */}
          <div className="relative p-4 rounded-xl bg-white dark:bg-stone-950 border border-black/[0.06] dark:border-white/[0.08] space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-stone-400 uppercase tracking-widest">Stage 03</span>
              <HardDrive className="w-3.5 h-3.5 text-amber-500" />
            </div>
            <div className="font-display font-semibold text-xs text-stone-900 dark:text-stone-100">
              Local SQLite WAL
            </div>
            <p className="text-[11px] font-sans text-stone-500 dark:text-stone-400 leading-relaxed">
              Persisted strictly inside <code className="font-mono text-[10px] bg-stone-100 dark:bg-stone-900 px-1 py-0.5 rounded">backend/next_location.db</code>. Zero remote database or tunnel.
            </p>
            <div className="text-[10px] font-mono text-amber-600 dark:text-amber-400 pt-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              SQLite 3.x WAL Mode
            </div>
          </div>

          {/* Stage 4 */}
          <div className="relative p-4 rounded-xl bg-white dark:bg-stone-950 border border-black/[0.06] dark:border-white/[0.08] space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-stone-400 uppercase tracking-widest">Stage 04</span>
              <CloudOff className="w-3.5 h-3.5 text-stone-400" />
            </div>
            <div className="font-display font-semibold text-xs text-stone-900 dark:text-stone-100">
              0 External Clouds
            </div>
            <p className="text-[11px] font-sans text-stone-500 dark:text-stone-400 leading-relaxed">
              No telemetry, tracking beacons, or ad networks. Predictive models run directly via Python in localhost memory.
            </p>
            <div className="text-[10px] font-mono text-stone-500 dark:text-stone-400 pt-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
              100% Offline Sovereign
            </div>
          </div>
        </div>
      </div>

      {/* Live Personal Footprint Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1 */}
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900/80 border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
            <span className="text-[11px] font-mono uppercase tracking-wider">Local Check-in Footprint</span>
            <Database className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-mono font-bold text-stone-900 dark:text-stone-100">
              {loadingStats ? '...' : historyTotal !== null ? historyTotal.toLocaleString() : '0'}
            </span>
            <span className="text-xs font-sans text-stone-500">records</span>
          </div>
          <div className="text-[11px] font-sans text-stone-500 dark:text-stone-400">
            Stored in local SQLite WAL database
          </div>
        </div>

        {/* Metric 2 */}
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900/80 border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
            <span className="text-[11px] font-mono uppercase tracking-wider">Consent Governance</span>
            {locationAllowed ? (
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-500" />
            )}
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-bold ${
                locationAllowed
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  locationAllowed ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                }`}
              />
              {locationAllowed ? 'ACTIVE PERMISSION' : 'RESTRICTED / COLD-START'}
            </span>
          </div>
          <div className="text-[11px] font-sans text-stone-500 dark:text-stone-400">
            {locationAllowed ? 'Personalized Markov & ML enabled' : 'Fallback to city-wide popular spots'}
          </div>
        </div>

        {/* Metric 3 */}
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900/80 border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
            <span className="text-[11px] font-mono uppercase tracking-wider">DPDP Legal Version</span>
            <Lock className="w-4 h-4 text-cyan-500" />
          </div>
          <div className="text-lg font-mono font-bold text-stone-900 dark:text-stone-100">
            {consent?.consent_version || 'v1.0-dpdp-2023'}
          </div>
          <div className="text-[11px] font-sans text-stone-500 dark:text-stone-400">
            Digital Personal Data Protection Act compliance
          </div>
        </div>

        {/* Metric 4 */}
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900/80 border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
            <span className="text-[11px] font-mono uppercase tracking-wider">Last Audit Entry</span>
            <Clock className="w-4 h-4 text-stone-400" />
          </div>
          <div className="text-xs font-mono font-semibold text-stone-900 dark:text-stone-100 truncate">
            {formattedUpdatedAt}
          </div>
          <div className="text-[11px] font-sans text-stone-500 dark:text-stone-400">
            Cryptographically logged on write
          </div>
        </div>
      </div>

      {/* Tactile Purpose-Based Consent Controls */}
      <div className="bg-white dark:bg-stone-900/80 rounded-2xl border border-black/[0.08] dark:border-white/[0.08] p-6 shadow-sm space-y-6">
        <div>
          <h2 className="text-base font-display font-bold text-stone-900 dark:text-stone-100 tracking-tight">
            Purpose-Based Consent Permissions
          </h2>
          <p className="text-xs font-sans text-stone-500 dark:text-stone-400 mt-1">
            Toggle processing permissions in real time. Under DPDP Section 6, granting or revoking consent never impacts account credentials or platform availability.
          </p>
        </div>

        <div className="space-y-4 divide-y divide-stone-100 dark:divide-stone-800/80">
          {/* Location Tracking Toggle */}
          <div className="pt-4 first:pt-0 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-display font-semibold text-stone-900 dark:text-stone-100">
                  Location Tracking & Trajectory Profiling
                </span>
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                    locationAllowed
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                  }`}
                >
                  {locationAllowed ? 'Active' : 'Revoked'}
                </span>
              </div>
              <p className="text-xs font-sans text-stone-500 dark:text-stone-400 leading-relaxed">
                Permits recording check-in coordinates, timestamps, and Uber H3 resolution-8 hexagonal indexing. When enabled, the model evaluates your personal transition matrix and 37 spatial features.
              </p>

              {/* Live Feature Preview Pill */}
              <div className="pt-1">
                {locationAllowed ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                    <Sparkles className="w-3 h-3 text-emerald-500" />
                    <span>Feature Active: Personalized Markov Chain & GBDT Top-K predictions</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                    <AlertTriangle className="w-3 h-3 text-amber-500" />
                    <span>Fallback Mode: City-wide popularity cold-start fallback (0 personal check-ins used)</span>
                  </div>
                )}
              </div>
            </div>

            {/* Custom Tactile Spring Switch */}
            <button
              type="button"
              role="switch"
              aria-checked={locationAllowed}
              onClick={() => setLocationAllowed(!locationAllowed)}
              className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border border-black/10 dark:border-white/10 transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-emerald-500/40 p-0.5 ${
                locationAllowed
                  ? 'bg-emerald-500'
                  : 'bg-stone-200 dark:bg-stone-800'
              }`}
            >
              <motion.span
                layout
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                className={`pointer-events-none inline-block h-5.5 w-5.5 rounded-full bg-white dark:bg-stone-900 shadow-md transform ${
                  locationAllowed ? 'translate-x-6' : 'translate-x-0'
                } flex items-center justify-center`}
              >
                {locationAllowed ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
                )}
              </motion.span>
            </button>
          </div>

          {/* Aggregated Analytics Toggle */}
          <div className="pt-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-display font-semibold text-stone-900 dark:text-stone-100">
                  Aggregated Mobility Analytics
                </span>
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                    analyticsAllowed
                      ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-500'
                  }`}
                >
                  {analyticsAllowed ? 'Active' : 'Disabled'}
                </span>
              </div>
              <p className="text-xs font-sans text-stone-500 dark:text-stone-400 leading-relaxed">
                Permits your anonymized venue-to-venue transition frequencies to contribute to the local Markov global transition matrix.
              </p>

              {/* Live Feature Preview Pill */}
              <div className="pt-1">
                {analyticsAllowed ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20">
                    <Sparkles className="w-3 h-3 text-cyan-500" />
                    <span>Anonymized Contribution: Contributes to local transition probability matrix</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono bg-stone-100 dark:bg-stone-800/80 text-stone-600 dark:text-stone-400 border border-stone-200 dark:border-stone-700">
                    <EyeOff className="w-3 h-3 text-stone-400" />
                    <span>Isolated: Trajectories excluded from global transition matrices</span>
                  </div>
                )}
              </div>
            </div>

            {/* Custom Tactile Spring Switch */}
            <button
              type="button"
              role="switch"
              aria-checked={analyticsAllowed}
              onClick={() => setAnalyticsAllowed(!analyticsAllowed)}
              className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border border-black/10 dark:border-white/10 transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-cyan-500/40 p-0.5 ${
                analyticsAllowed
                  ? 'bg-cyan-500'
                  : 'bg-stone-200 dark:bg-stone-800'
              }`}
            >
              <motion.span
                layout
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                className={`pointer-events-none inline-block h-5.5 w-5.5 rounded-full bg-white dark:bg-stone-900 shadow-md transform ${
                  analyticsAllowed ? 'translate-x-6' : 'translate-x-0'
                } flex items-center justify-center`}
              >
                {analyticsAllowed ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-500" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
                )}
              </motion.span>
            </button>
          </div>
        </div>

        {/* Update Button */}
        <div className="pt-2 flex items-center justify-end border-t border-stone-100 dark:border-stone-800/80">
          <button
            onClick={handleSaveConsent}
            disabled={savingConsent}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-mono font-bold text-white bg-stone-900 dark:bg-stone-100 dark:text-stone-900 hover:bg-stone-800 dark:hover:bg-white shadow-sm transition-all disabled:opacity-50"
          >
            {savingConsent ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Writing to SQLite...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>Commit Consent Policy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Anonymization Preview & Differential Privacy Card */}
      <div className="bg-white dark:bg-stone-900/80 rounded-2xl border border-black/[0.08] dark:border-white/[0.08] p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-display font-bold text-stone-900 dark:text-stone-100 tracking-tight">
              Spatial Anonymization & DPDP Export Preview
            </h2>
            <p className="text-xs font-sans text-stone-500 dark:text-stone-400 mt-0.5">
              Compare how your raw database check-in coordinates are sanitized before any CSV export or aggregate training.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl p-1 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-mono">
              <button
                type="button"
                onClick={() => setActivePreviewTab('raw')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  activePreviewTab === 'raw'
                    ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs font-bold'
                    : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                Raw Database
              </button>
              <button
                type="button"
                onClick={() => setActivePreviewTab('anonymized')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  activePreviewTab === 'anonymized'
                    ? 'bg-white dark:bg-stone-900 text-emerald-600 dark:text-emerald-400 shadow-xs font-bold'
                    : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                Sanitized DPDP Export
              </button>
            </div>

            <button
              onClick={handleDownloadSanitizedCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 hover:bg-emerald-500/20 transition-colors"
              title="Download sanitized CSV export"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Sanitized CSV</span>
            </button>
          </div>
        </div>

        {/* Code View Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          {/* Raw Panel */}
          <div className={`p-4 rounded-xl border transition-all ${
            activePreviewTab === 'raw'
              ? 'bg-amber-500/5 border-amber-500/30'
              : 'bg-stone-50 dark:bg-stone-950/60 border-stone-200 dark:border-stone-800/80 opacity-60'
          }`}>
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-black/[0.06] dark:border-white/[0.06]">
              <div className="flex items-center gap-1.5 text-xs font-mono text-amber-600 dark:text-amber-400 font-semibold">
                <Eye className="w-3.5 h-3.5" />
                <span>Raw Check-In Record</span>
              </div>
              <span className="text-[10px] font-mono text-stone-400">Strictly Localhost Only</span>
            </div>
            <pre className="text-[11px] font-mono text-stone-800 dark:text-stone-200 overflow-x-auto p-2 leading-relaxed">
{JSON.stringify(
  {
    user_id: user?.id || 1,
    user_email: user?.email || 'arjun.mehta@example.com',
    place_name: 'Broadway Cafe',
    category: 'Cafe',
    latitude: 40.712776,
    longitude: -74.005974,
    timestamp: '2026-11-28T09:15:22.104Z',
    device_id: 'macbook-pro-local-client',
  },
  null,
  2
)}
            </pre>
          </div>

          {/* Sanitized Panel */}
          <div className={`p-4 rounded-xl border transition-all ${
            activePreviewTab === 'anonymized'
              ? 'bg-emerald-500/5 border-emerald-500/30'
              : 'bg-stone-50 dark:bg-stone-950/60 border-stone-200 dark:border-stone-800/80 opacity-60'
          }`}>
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-black/[0.06] dark:border-white/[0.06]">
              <div className="flex items-center gap-1.5 text-xs font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Sanitized DPDP Export</span>
              </div>
              <span className="text-[10px] font-mono text-emerald-500 font-semibold">Protected</span>
            </div>
            <pre className="text-[11px] font-mono text-emerald-800 dark:text-emerald-300 overflow-x-auto p-2 leading-relaxed">
{JSON.stringify(
  {
    user_hash: 'sha256:7f83b165...e241',
    user_email: '[REDACTED_PII]',
    place_name: 'Cafe Venue (Indiranagar)',
    category: 'Cafe',
    h3_cell: '8860145b23fffff',
    lat_approx: 40.713,
    lon_approx: -74.006,
    timestamp_bucket: '2026-11-28T09:00:00Z',
  },
  null,
  2
)}
            </pre>
          </div>
        </div>

        {/* Protection Explanations */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs font-sans text-stone-500 dark:text-stone-400">
          <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950/50 border border-stone-200/60 dark:border-stone-800/60">
            <div className="font-mono text-[11px] font-semibold text-stone-800 dark:text-stone-200 mb-1">
              H3 Res-8 Spatial Masking
            </div>
            Coordinates are mapped to a 460-meter hexagonal cell boundary, obfuscating doorway-level precision.
          </div>
          <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950/50 border border-stone-200/60 dark:border-stone-800/60">
            <div className="font-mono text-[11px] font-semibold text-stone-800 dark:text-stone-200 mb-1">
              3-Decimal Rounding
            </div>
            Latitude and longitude truncated to ~110m precision to prevent building-level trajectory tracing.
          </div>
          <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950/50 border border-stone-200/60 dark:border-stone-800/60">
            <div className="font-mono text-[11px] font-semibold text-stone-800 dark:text-stone-200 mb-1">
              SHA-256 Pseudonymization
            </div>
            Account IDs and emails hashed with a salted digest before any exported or shared CSV generation.
          </div>
        </div>
      </div>

      {/* Right to be Forgotten — Danger Zone */}
      <div className="rounded-2xl border border-rose-500/25 bg-rose-500/5 dark:bg-rose-950/15 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-display font-bold text-sm tracking-tight">
              <Trash2 className="w-4 h-4" />
              <span>Right to be Forgotten (DPDP Section 12 & GDPR Article 17)</span>
            </div>
            <p className="text-xs font-sans text-rose-900/80 dark:text-rose-300/80 max-w-2xl leading-relaxed">
              Permanently purges all your check-in records, session splits, Markov transition weights, and prediction feedback from the local SQLite database. 
              This operation is non-reversible.
            </p>
          </div>

          <button
            onClick={() => {
              setDeleteConfirmationText('');
              setShowDeleteModal(true);
            }}
            className="px-4 py-2.5 rounded-xl text-xs font-mono font-bold text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 hover:bg-rose-500/20 transition-colors shrink-0 shadow-xs flex items-center gap-2"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Purge Footprint</span>
          </button>
        </div>
      </div>

      {/* Danger Zone Confirmation Modal */}
      <AnimatePresence>
        {showDeleteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white dark:bg-stone-900 rounded-2xl max-w-md w-full p-6 border border-rose-500/30 shadow-2xl space-y-5"
            >
              <div className="flex items-start gap-3.5 text-rose-600 dark:text-rose-400">
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-stone-900 dark:text-stone-100 tracking-tight">
                    Confirm Irreversible Data Erasure
                  </h3>
                  <p className="text-xs font-mono text-stone-500 dark:text-stone-400 mt-0.5">
                    Target: User #{user?.id} ({user?.email})
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs font-sans text-stone-600 dark:text-stone-300 leading-relaxed bg-stone-50 dark:bg-stone-950/50 p-3.5 rounded-xl border border-black/[0.06] dark:border-white/[0.06]">
                <p>
                  This action will permanently delete:
                </p>
                <ul className="list-disc list-inside font-mono text-[11px] text-stone-700 dark:text-stone-300 space-y-1">
                  <li>All trajectory check-ins from <code className="text-rose-600 dark:text-rose-400">check_ins</code></li>
                  <li>Mobility clusters from <code className="text-rose-600 dark:text-rose-400">sessions</code></li>
                  <li>Prediction telemetry from <code className="text-rose-600 dark:text-rose-400">predictions_log</code></li>
                  <li>Feature store vectors from <code className="text-rose-600 dark:text-rose-400">feature_store</code></li>
                </ul>
              </div>

              <div className="space-y-3">
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-stone-50 dark:bg-stone-950/40 border border-stone-200 dark:border-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deleteAccountToo}
                    onChange={(e) => setDeleteAccountToo(e.target.checked)}
                    className="rounded text-rose-600 focus:ring-rose-500 h-4 w-4 bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700"
                  />
                  <span className="text-xs font-sans text-stone-700 dark:text-stone-300">
                    Also delete user login credentials (full account sign-out)
                  </span>
                </label>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-stone-500 dark:text-stone-400 block">
                    Type <strong className="text-rose-600 dark:text-rose-400">DELETE</strong> to confirm:
                  </label>
                  <input
                    type="text"
                    value={deleteConfirmationText}
                    onChange={(e) => setDeleteConfirmationText(e.target.value)}
                    placeholder="DELETE"
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40 uppercase"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  disabled={deleting}
                  className="px-4 py-2 rounded-xl text-xs font-mono text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteDeletion}
                  disabled={deleting || deleteConfirmationText.trim().toUpperCase() !== 'DELETE'}
                  className="px-4 py-2 rounded-xl text-xs font-mono font-bold text-white bg-rose-600 hover:bg-rose-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 shadow-sm"
                >
                  {deleting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Purging SQLite...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Execute Purge</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default PrivacyConsentPage;
