import React, { useState, useEffect, useRef } from 'react';
import api from '../../services/api';
import {
  Calendar,
  Filter,
  Download,
  RotateCcw,
  Tag,
  Clock,
  ShieldCheck,
  Layers,
  X,
  Check,
} from 'lucide-react';

const WEEKDAYS = [
  { label: 'All', value: 'all' },
  { label: 'M', value: '0', title: 'Monday' },
  { label: 'T', value: '1', title: 'Tuesday' },
  { label: 'W', value: '2', title: 'Wednesday' },
  { label: 'T', value: '3', title: 'Thursday' },
  { label: 'F', value: '4', title: 'Friday' },
  { label: 'S', value: '5', title: 'Saturday' },
  { label: 'S', value: '6', title: 'Sunday' },
];

const LIMIT_OPTIONS = [
  { label: '50', value: 50 },
  { label: '150', value: 150 },
  { label: '300', value: 300 },
  { label: 'Max', value: 1000 },
];

export const HistoryFilterBar = ({
  userId,
  filters,
  onFilterChange,
  onResetFilters,
  totalMatching,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [categories, setCategories] = useState([]);
  const [anonymizeExport, setAnonymizeExport] = useState(false);
  const [exporting, setExporting] = useState(false);
  const popoverRef = useRef(null);

  // Load distinct categories
  useEffect(() => {
    let mounted = true;
    const fetchCategories = async () => {
      try {
        const cats = await api.getPlaceCategories();
        if (mounted && Array.isArray(cats)) {
          setCategories(cats.map((c) => (typeof c === 'string' ? c : c.category)));
        }
      } catch (err) {
        console.warn('Could not load categories:', err.message);
      }
    };
    fetchCategories();
    return () => {
      mounted = false;
    };
  }, []);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleExportCsv = () => {
    try {
      setExporting(true);
      const url = api.getHistoryExportUrl(userId, {
        start_date: filters.startDate || undefined,
        end_date: filters.endDate || undefined,
        anonymize: anonymizeExport,
      });

      const a = document.createElement('a');
      a.href = url;
      a.download = `user_${userId}_history${anonymizeExport ? '_anonymized' : ''}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setTimeout(() => setExporting(false), 800);
    }
  };

  const activeFilterCount = [
    filters.category !== 'all',
    Boolean(filters.startDate),
    Boolean(filters.endDate),
    filters.weekday !== 'all',
    filters.limit !== 150,
  ].filter(Boolean).length;

  return (
    <div className="relative inline-block" ref={popoverRef}>
      {/* Filter Trigger Pill */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono transition-all backdrop-blur-xl border ${
          activeFilterCount > 0
            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 shadow-hud-emerald'
            : isOpen
            ? 'bg-stone-200/90 dark:bg-stone-800/90 border-black/15 dark:border-white/15 text-stone-900 dark:text-stone-100'
            : 'bg-white/80 dark:bg-stone-900/80 border-black/[0.08] dark:border-white/[0.08] text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-stone-100 shadow-xs'
        }`}
      >
        <Filter className="w-3.5 h-3.5" />
        <span className="font-sans font-medium text-xs">Filters</span>
        {activeFilterCount > 0 && (
          <span className="w-4 h-4 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center">
            {activeFilterCount}
          </span>
        )}
      </button>

      {/* Floating Glass Filter Popover */}
      {isOpen && (
        <div className="absolute top-full left-0 mt-2 w-80 sm:w-96 rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white/95 dark:bg-stone-900/95 backdrop-blur-2xl shadow-2xl z-50 p-4 space-y-4 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.06] pb-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-display font-bold text-stone-900 dark:text-stone-100">
                Filter Trajectory Visits
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400">
                {totalMatching} matching
              </span>
            </div>
            {activeFilterCount > 0 && (
              <button
                onClick={onResetFilters}
                className="text-[11px] font-mono text-rose-500 hover:text-rose-600 flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Category Chips / Selector */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
              <Tag className="w-3 h-3 text-cyan-500" />
              <span>Category</span>
            </label>
            <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => onFilterChange({ ...filters, category: 'all' })}
                className={`px-2 py-0.5 rounded-lg text-[11px] font-sans transition-all ${
                  filters.category === 'all'
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-semibold'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onFilterChange({ ...filters, category: cat })}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-sans transition-all ${
                    filters.category === cat
                      ? 'bg-emerald-500 text-white font-semibold shadow-xs'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Date Range Inputs */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
              <Calendar className="w-3 h-3 text-emerald-500" />
              <span>Date Range</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={filters.startDate}
                onChange={(e) => onFilterChange({ ...filters, startDate: e.target.value })}
                className="px-2.5 py-1 text-xs font-mono rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-50 dark:bg-stone-950 text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                title="Start date"
              />
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => onFilterChange({ ...filters, endDate: e.target.value })}
                className="px-2.5 py-1 text-xs font-mono rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-50 dark:bg-stone-950 text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                title="End date"
              />
            </div>
          </div>

          {/* Weekday Filter */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
              <Clock className="w-3 h-3 text-amber-500" />
              <span>Day of Week</span>
            </label>
            <div className="grid grid-cols-8 gap-1">
              {WEEKDAYS.map((wd) => (
                <button
                  key={wd.value}
                  type="button"
                  title={wd.title}
                  onClick={() => onFilterChange({ ...filters, weekday: wd.value })}
                  className={`py-1 rounded-lg text-center text-[10px] font-mono font-bold transition-all ${
                    filters.weekday === wd.value
                      ? 'bg-emerald-500 text-white shadow-xs'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {wd.label}
                </button>
              ))}
            </div>
          </div>

          {/* Limit Selector */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
              <Layers className="w-3 h-3 text-cyan-500" />
              <span>Visit Cap</span>
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {LIMIT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onFilterChange({ ...filters, limit: opt.value })}
                  className={`py-1 text-center text-xs font-mono rounded-lg transition-all ${
                    filters.limit === opt.value
                      ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-bold'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Anonymized Export Section */}
          <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.06] space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={anonymizeExport}
                onChange={(e) => setAnonymizeExport(e.target.checked)}
                className="rounded text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5 bg-stone-100 dark:bg-stone-800"
              />
              <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-500" />
                Sanitize DPDP (3-decimal + H3)
              </span>
            </label>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exporting}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-mono font-bold bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? 'Generating CSV...' : 'Download History CSV'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default HistoryFilterBar;
