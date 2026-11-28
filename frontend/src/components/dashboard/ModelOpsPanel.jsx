import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  RotateCcw,
  CheckCircle2,
  Cpu,
  Layers,
  Database,
  Play,
  Loader2,
  Users,
  Check,
  AlertTriangle,
  RefreshCw,
  Zap,
} from 'lucide-react';

export const ModelOpsPanel = ({ onRefreshMetrics }) => {
  const { demoUsers } = useAuth();
  const { addToast } = useToast();

  // Model switching state
  const [modelsList, setModelsList] = useState([]);
  const [selectedVersion, setSelectedVersion] = useState('v2.0');
  const [switchingModel, setSwitchingModel] = useState(false);

  // Retrain trigger state
  const [retraining, setRetraining] = useState(false);
  const [retrainStatus, setRetrainStatus] = useState(null);

  // Batch runner state
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [batchTopK, setBatchTopK] = useState(3);
  const [batchJobId, setBatchJobId] = useState(null);
  const [batchJobStatus, setBatchJobStatus] = useState(null);
  const [runningBatch, setRunningBatch] = useState(false);

  // Fetch admin models list & retrain status
  const loadAdminData = async () => {
    try {
      const modelsData = await api.getModels();
      setModelsList(modelsData.models || []);
      setSelectedVersion(modelsData.active_model_version || 'v2.0');

      const retrainData = await api.getRetrainStatus();
      setRetrainStatus(retrainData);
    } catch (err) {
      console.warn('Could not load admin models or retrain status:', err.message);
    }
  };

  useEffect(() => {
    loadAdminData();
    if (demoUsers.length > 0) {
      setSelectedUserIds(demoUsers.slice(0, 3).map((u) => u.id));
    }
  }, [demoUsers]);

  // Model Version Switcher
  const handleSwitchModelVersion = async (targetVersion) => {
    try {
      setSwitchingModel(true);
      const res = await api.switchModelVersion({ model_version: targetVersion });
      setSelectedVersion(res.active_version);
      addToast(
        `Activated model version ${targetVersion} (In-memory prediction cache invalidated)`,
        'success'
      );
      await loadAdminData();
      if (onRefreshMetrics) onRefreshMetrics();
    } catch (err) {
      addToast(`Switch failed: ${err.message}`, 'error');
    } finally {
      setSwitchingModel(false);
    }
  };

  // Pipeline Retrain Trigger
  const handleTriggerRetrain = async () => {
    try {
      setRetraining(true);
      const res = await api.triggerRetrain();
      setRetrainStatus(res);
      addToast(
        'Local mobility data pipeline & train-split feature store successfully rebuilt!',
        'success'
      );
      if (onRefreshMetrics) onRefreshMetrics();
    } catch (err) {
      addToast(`Retrain trigger failed: ${err.message}`, 'error');
    } finally {
      setRetraining(false);
    }
  };

  // Async Batch Prediction Runner
  const handleLaunchBatch = async () => {
    if (selectedUserIds.length === 0) {
      addToast('Please select at least 1 user for the batch run.', 'warning');
      return;
    }

    try {
      setRunningBatch(true);
      const job = await api.batchPredict({
        user_ids: selectedUserIds,
        top_k: batchTopK,
      });
      setBatchJobId(job.job_id);
      setBatchJobStatus(job);
      addToast(`Launched batch prediction job ${job.job_id}`, 'info');

      // Poll until completed
      let attempts = 0;
      const pollTimer = setInterval(async () => {
        attempts += 1;
        try {
          const updatedJob = await api.getBatchStatus(job.job_id);
          setBatchJobStatus(updatedJob);
          if (updatedJob.status === 'completed' || updatedJob.status === 'failed' || attempts > 20) {
            clearInterval(pollTimer);
            setRunningBatch(false);
            if (updatedJob.status === 'completed') {
              addToast('Batch prediction job completed successfully!', 'success');
            }
          }
        } catch {
          clearInterval(pollTimer);
          setRunningBatch(false);
        }
      }, 300);
    } catch (err) {
      setRunningBatch(false);
      addToast(`Batch launch failed: ${err.message}`, 'error');
    }
  };

  const handleToggleUserSelection = (userId) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSelectAllUsers = () => {
    if (selectedUserIds.length === demoUsers.length) {
      setSelectedUserIds([]);
    } else {
      setSelectedUserIds(demoUsers.map((u) => u.id));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* 1. Zero-Downtime Model Switcher */}
      <div className="p-5 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-4 text-xs">
        <div>
          <h3 className="text-sm font-display font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-500" />
            Model Version Hot-Swap
          </h3>
          <p className="text-stone-500 dark:text-stone-400 mt-0.5">
            Switch production routing with zero server downtime. Cache is flushed instantly.
          </p>
        </div>

        <div className="space-y-2">
          {modelsList.length === 0 ? (
            <div className="text-stone-400 text-center py-2 font-mono">Loading model registry...</div>
          ) : (
            modelsList.map((m) => {
              const isSelected = selectedVersion === m.model_version;
              return (
                <div
                  key={m.model_version}
                  onClick={() => handleSwitchModelVersion(m.model_version)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                    isSelected
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-stone-900 dark:text-stone-100 shadow-hud-emerald ring-1 ring-emerald-500/30'
                      : 'border-black/[0.06] dark:border-white/[0.06] hover:bg-stone-100/60 dark:hover:bg-stone-800/60 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-sm">
                        {m.model_version}
                      </span>
                      <span className="text-[10px] text-stone-400 font-mono">({m.model_name})</span>
                    </div>
                    <div className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
                      Acc@1: {(m.acc_at_1 * 100).toFixed(1)}% · Latency: {m.avg_latency_ms.toFixed(1)}ms
                    </div>
                  </div>

                  <div className="shrink-0">
                    {isSelected ? (
                      <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        <Check className="w-3 h-3" />
                        ACTIVE
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono text-stone-400 hover:text-stone-700 dark:hover:text-stone-200">
                        Activate
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 2. Feature Store Pipeline Rebuild Stepper */}
      <div className="p-5 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-4 text-xs">
        <div>
          <h3 className="text-sm font-display font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-500" />
            Feature Store & Pipeline Rebuild
          </h3>
          <p className="text-stone-500 dark:text-stone-400 mt-0.5">
            Recalculates 24h gap sessions, 80/10/10 chronological splits, and train-only transitions.
          </p>
        </div>

        <button
          onClick={handleTriggerRetrain}
          disabled={retraining}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-mono text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 shadow-hud-emerald transition-all disabled:opacity-50"
        >
          {retraining ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Rebuilding Pipeline & Splits...</span>
            </>
          ) : (
            <>
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Rebuild Local Feature Store</span>
            </>
          )}
        </button>

        {/* Stepper Status Indicators */}
        <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950/60 border border-black/[0.06] dark:border-white/[0.06] space-y-2 text-[11px] font-mono">
          <div className="flex items-center justify-between">
            <span className="font-bold text-stone-700 dark:text-stone-300">Pipeline Status:</span>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
              {retrainStatus?.status || 'IDLE'}
            </span>
          </div>

          <p className="text-stone-500 dark:text-stone-400 font-sans text-xs">
            {retrainStatus?.message || 'Feature store is up to date with SQLite check-ins.'}
          </p>

          {retrainStatus?.session_stats && (
            <div className="text-stone-600 dark:text-stone-300 border-t border-black/[0.06] dark:border-white/[0.06] pt-2 space-y-1">
              <div>Sessions: {retrainStatus.session_stats.total_sessions} partitioned</div>
              <div>
                Splits: Train {retrainStatus.session_stats.split_counts?.train} · Test {retrainStatus.session_stats.split_counts?.test}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Async Batch Prediction Studio */}
      <div className="p-5 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-4 text-xs">
        <div>
          <h3 className="text-sm font-display font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Layers className="w-4 h-4 text-amber-500" />
            Async Batch Prediction Studio
          </h3>
          <p className="text-stone-500 dark:text-stone-400 mt-0.5">
            Dispatches non-blocking batch inference across personas via background workers.
          </p>
        </div>

        {/* Persona Multi-Select Chips */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-stone-500">Target Personas:</span>
            <button
              type="button"
              onClick={handleSelectAllUsers}
              className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline"
            >
              {selectedUserIds.length === demoUsers.length ? 'Deselect All' : 'Select All'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {demoUsers.map((u) => {
              const isSelected = selectedUserIds.includes(u.id);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleToggleUserSelection(u.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold transition-all border ${
                    isSelected
                      ? 'bg-amber-500 text-white border-amber-400 shadow-sm'
                      : 'bg-stone-100 dark:bg-stone-800 border-black/[0.06] dark:border-white/[0.06] text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {u.name.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-black/[0.06] dark:border-white/[0.06] bg-stone-50 dark:bg-stone-950 text-stone-700 dark:text-stone-300 font-mono text-xs">
            <span className="text-[11px] text-stone-400">Top-K:</span>
            <select
              value={batchTopK}
              onChange={(e) => setBatchTopK(Number(e.target.value))}
              className="bg-transparent font-bold focus:outline-none cursor-pointer"
            >
              <option value={3}>3</option>
              <option value={5}>5</option>
            </select>
          </div>

          <button
            onClick={handleLaunchBatch}
            disabled={runningBatch || selectedUserIds.length === 0}
            className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl font-mono text-xs font-bold text-white bg-amber-600 hover:bg-amber-500 shadow-sm transition-all disabled:opacity-50"
          >
            {runningBatch ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>Run Batch ({selectedUserIds.length})</span>
          </button>
        </div>

        {/* Batch Job Results */}
        {batchJobStatus && (
          <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950/60 border border-black/[0.06] dark:border-white/[0.06] space-y-2 text-[11px]">
            <div className="flex items-center justify-between font-mono">
              <span className="text-stone-400 font-bold">{batchJobStatus.job_id}</span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                  batchJobStatus.status === 'completed'
                    ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/25'
                    : 'bg-amber-500/15 text-amber-600 animate-pulse border border-amber-500/25'
                }`}
              >
                {batchJobStatus.status}
              </span>
            </div>

            {batchJobStatus.results && (
              <div className="space-y-1 pt-1 max-h-36 overflow-y-auto font-mono text-[10px]">
                {Object.entries(batchJobStatus.results).map(([uid, r]) => {
                  const demoName = demoUsers.find((d) => String(d.id) === String(uid))?.name || `User ${uid}`;
                  const top1 = r.predictions?.[0];
                  return (
                    <div key={uid} className="flex justify-between border-b border-black/[0.04] dark:border-white/[0.04] pb-1">
                      <span className="font-sans font-semibold text-stone-800 dark:text-stone-200">
                        {demoName}:
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold truncate max-w-[140px]">
                        {top1?.name || 'N/A'} ({(top1?.prob * 100).toFixed(0)}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ModelOpsPanel;
