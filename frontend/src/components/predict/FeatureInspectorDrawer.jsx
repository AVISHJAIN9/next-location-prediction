import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Code2,
  X,
  Search,
  Copy,
  Check,
  Cpu,
  Layers,
  Clock,
  MapPin,
  History,
  User,
  CloudSun,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';

export const FeatureInspectorDrawer = ({ isOpen, onClose, contextFeatures }) => {
  const { addToast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const groupedFeatures = useMemo(() => {
    if (!contextFeatures) return {};

    const groups = {
      'Temporal Dynamics (8)': { icon: Clock, color: 'text-amber-500', items: {} },
      'Current Location (5)': { icon: MapPin, color: 'text-cyan-500', items: {} },
      'Recent History & Session (7)': { icon: History, color: 'text-emerald-500', items: {} },
      'User Lifestyle Profile (6)': { icon: User, color: 'text-indigo-500', items: {} },
      'Candidate Venue Features (7)': { icon: Layers, color: 'text-purple-500', items: {} },
      'Context Weather & POI (4)': { icon: CloudSun, color: 'text-sky-500', items: {} },
    };

    Object.entries(contextFeatures).forEach(([key, val]) => {
      if (
        key.includes('hour') ||
        key.includes('day') ||
        key.includes('month') ||
        key.includes('weekend') ||
        key.includes('holiday') ||
        key.includes('time_bucket')
      ) {
        groups['Temporal Dynamics (8)'].items[key] = val;
      } else if (key.startsWith('current_')) {
        groups['Current Location (5)'].items[key] = val;
      } else if (
        key.startsWith('prev_') ||
        key.includes('time_since') ||
        key.includes('dist_from_prev') ||
        key.includes('speed') ||
        key.includes('visits_last_24h') ||
        key.includes('session')
      ) {
        groups['Recent History & Session (7)'].items[key] = val;
      } else if (key.startsWith('user_') || key.includes('entropy') || key.includes('home') || key.includes('work')) {
        groups['User Lifestyle Profile (6)'].items[key] = val;
      } else if (key.startsWith('cand_') || key.includes('markov') || key.includes('popularity')) {
        groups['Candidate Venue Features (7)'].items[key] = val;
      } else {
        groups['Context Weather & POI (4)'].items[key] = val;
      }
    });

    return groups;
  }, [contextFeatures]);

  const handleCopyJson = () => {
    if (!contextFeatures) return;
    navigator.clipboard.writeText(JSON.stringify(contextFeatures, null, 2));
    setCopied(true);
    addToast('37 ML Features JSON copied to clipboard!', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, x: 40 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 40 }}
        transition={{ type: 'spring', damping: 25, stiffness: 220 }}
        className="w-full max-w-lg h-full glass-hud border-l border-black/[0.08] dark:border-white/[0.08] shadow-2xl flex flex-col bg-white/95 dark:bg-stone-900/95 backdrop-blur-2xl"
      >
        {/* Drawer Header */}
        <div className="p-4 border-b border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display font-bold text-sm text-stone-900 dark:text-stone-100">
                37-Feature Store Telemetry
              </h3>
              <p className="text-[11px] font-mono text-stone-400">
                Live feature vector passed to Model Adapter
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyJson}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-mono font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 transition-colors"
              title="Copy complete JSON feature payload"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy JSON'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="p-3 border-b border-black/[0.04] dark:border-white/[0.04]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter features by key name (e.g., 'hour', 'dist')..."
              className="w-full pl-8 pr-3 py-1.5 text-xs font-mono rounded-xl bg-stone-50 dark:bg-stone-950/60 border border-black/[0.06] dark:border-white/[0.08] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Features Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {Object.entries(groupedFeatures).map(([groupTitle, groupData]) => {
            const GroupIcon = groupData.icon;
            const items = Object.entries(groupData.items).filter(([k]) =>
              k.toLowerCase().includes(searchQuery.toLowerCase())
            );

            if (items.length === 0) return null;

            return (
              <div key={groupTitle} className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider">
                  <GroupIcon className={`w-3.5 h-3.5 ${groupData.color}`} />
                  <span>{groupTitle}</span>
                  <span className="text-[10px] text-stone-400 font-normal">
                    ({items.length} keys)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {items.map(([key, val]) => {
                    const formattedVal =
                      typeof val === 'number'
                        ? Number.isInteger(val)
                          ? val
                          : val.toFixed(4)
                        : typeof val === 'boolean'
                        ? val ? 'true' : 'false'
                        : String(val);

                    return (
                      <div
                        key={key}
                        className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-950/50 border border-black/[0.04] dark:border-white/[0.06] text-xs font-mono space-y-0.5"
                      >
                        <span className="text-[10px] text-stone-400 block truncate" title={key}>
                          {key}
                        </span>
                        <strong className="text-emerald-600 dark:text-emerald-400 truncate block">
                          {formattedVal}
                        </strong>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
};

export default FeatureInspectorDrawer;
