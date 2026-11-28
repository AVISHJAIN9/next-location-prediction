import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import {
  Search,
  MapPin,
  Sparkles,
  BarChart3,
  ShieldCheck,
  UserCheck,
  Moon,
  Sun,
  Cpu,
  RefreshCw,
  CornerDownLeft,
  ArrowUpDown,
  Command,
  Dna,
} from 'lucide-react';

export const CommandPalette = ({ isOpen, onClose, onStartTour }) => {
  const navigate = useNavigate();
  const { demoUsers, switchDemoUser } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { addToast } = useToast();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [placeResults, setPlaceResults] = useState([]);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const inputRef = useRef(null);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setPlaceResults([]);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Debounced search for places if query has 2+ chars
  useEffect(() => {
    if (!query.trim() || query.length < 2) {
      setPlaceResults([]);
      setIsSearchingPlaces(false);
      return;
    }

    let isMounted = true;
    setIsSearchingPlaces(true);
    const timer = setTimeout(async () => {
      try {
        const places = await api.searchPlaces(query.trim(), 6);
        if (isMounted) {
          setPlaceResults(places || []);
        }
      } catch (err) {
        // silent search fail
      } finally {
        if (isMounted) setIsSearchingPlaces(false);
      }
    }, 180);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [query]);

  // Assemble all command items
  const baseNavigation = [
    {
      id: 'action-tour',
      category: 'Product Tour',
      label: 'Start Guided Product Demo',
      subtitle: '5-step choreographed showcase across real endpoints and personas',
      icon: Sparkles,
      badge: '90s Tour',
      action: () => {
        onClose();
        if (onStartTour) onStartTour();
      },
    },
    {
      id: 'nav-map',
      category: 'Navigation',
      label: 'Explore History Map & Trajectories',
      subtitle: 'Chronological Bengaluru check-ins, polylines, and live stream',
      icon: MapPin,
      badge: '/map',
      action: () => navigate('/map'),
    },
    {
      id: 'nav-insights',
      category: 'Navigation',
      label: 'Mobility DNA Behavioral Studio',
      subtitle: '7x24 circadian matrix, Shannon entropy, and origin-destination flows',
      icon: Dna,
      badge: '/insights',
      action: () => navigate('/insights'),
    },
    {
      id: 'nav-predict',
      category: 'Navigation',
      label: 'Prediction Studio',
      subtitle: 'Context-aware inference, H3 confidence polygons, and what-if simulation',
      icon: Sparkles,
      badge: '/predict',
      action: () => navigate('/predict'),
    },
    {
      id: 'nav-dashboard',
      category: 'Navigation',
      label: 'Model Telemetry & Drift Dashboard',
      subtitle: 'Offline benchmarks, A/B routing, p95 latency, and data drift',
      icon: BarChart3,
      badge: '/dashboard',
      action: () => navigate('/dashboard'),
    },
    {
      id: 'nav-privacy',
      category: 'Navigation',
      label: 'Privacy Vault & DPDP Consent',
      subtitle: 'Granular consent, data download, and right to be forgotten',
      icon: ShieldCheck,
      badge: '/privacy',
      action: () => navigate('/privacy'),
    },
  ];

  const demoPersonaItems = demoUsers.map((du) => ({
    id: `persona-${du.id}`,
    category: 'Switch Demo Persona',
    label: `Switch to ${du.name}`,
    subtitle: `${du.email} • ${du.checkin_count} check-ins`,
    icon: UserCheck,
    badge: du.checkin_count === 0 ? 'Cold Start' : `${du.checkin_count} visits`,
    action: async () => {
      try {
        await switchDemoUser(du.id);
        addToast(`Switched active persona to ${du.name}`, 'success');
      } catch (err) {
        addToast(`Failed to switch: ${err.message}`, 'error');
      }
    },
  }));

  const systemActions = [
    {
      id: 'sys-theme',
      category: 'System Actions',
      label: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      subtitle: 'Toggle between Warm Ceramic and Obsidian themes',
      icon: isDark ? Sun : Moon,
      badge: isDark ? 'Ceramic' : 'Obsidian',
      action: () => toggleTheme(),
    },
    {
      id: 'sys-model-v2',
      category: 'System Actions',
      label: 'Activate Model v2.0 (Ensemble Routine)',
      subtitle: 'Switch active prediction backend to lifestyle routine model',
      icon: Cpu,
      badge: 'v2.0 Active',
      action: async () => {
        try {
          await api.switchModelVersion({ model_version: 'v2.0' });
          addToast('Model v2.0 (Ensemble Routine) activated', 'success');
        } catch (err) {
          addToast(`Model switch error: ${err.message}`, 'error');
        }
      },
    },
    {
      id: 'sys-model-v1',
      category: 'System Actions',
      label: 'Activate Model v1.0 (Statistical Markov)',
      subtitle: 'Switch active prediction backend to Markov baseline',
      icon: Cpu,
      badge: 'v1.0 Markov',
      action: async () => {
        try {
          await api.switchModelVersion({ model_version: 'v1.0' });
          addToast('Model v1.0 (Statistical Markov) activated', 'success');
        } catch (err) {
          addToast(`Model switch error: ${err.message}`, 'error');
        }
      },
    },
    {
      id: 'sys-retrain',
      category: 'System Actions',
      label: 'Trigger Data Pipeline Retrain',
      subtitle: 'Recompute sessions, splits, and feature store from check-ins',
      icon: RefreshCw,
      badge: 'Retrain',
      action: async () => {
        try {
          await api.triggerRetrain();
          addToast('Data pipeline refresh initiated successfully', 'success');
        } catch (err) {
          addToast(`Retrain error: ${err.message}`, 'error');
        }
      },
    },
  ];

  const placeItems = placeResults.map((p) => ({
    id: `place-${p.place_id}`,
    category: 'Bengaluru Venues',
    label: p.name,
    subtitle: `${p.category} • H3 ${p.h3_cell}`,
    icon: MapPin,
    badge: p.category,
    action: () => {
      navigate(`/map?focus=${p.place_id}&lat=${p.lat}&lon=${p.lon}`);
      addToast(`Focused on ${p.name}`, 'info');
    },
  }));

  // Filter items by search query
  const qLower = query.toLowerCase().trim();
  const allStaticItems = [...baseNavigation, ...demoPersonaItems, ...systemActions];

  const filteredItems = [
    ...placeItems,
    ...allStaticItems.filter((item) => {
      if (!qLower) return true;
      return (
        item.label.toLowerCase().includes(qLower) ||
        item.subtitle.toLowerCase().includes(qLower) ||
        item.category.toLowerCase().includes(qLower)
      );
    }),
  ];

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e) => {
      if (!isOpen) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredItems.length));
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev <= 0 ? Math.max(0, filteredItems.length - 1) : prev - 1
        );
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const selected = filteredItems[selectedIndex];
        if (selected) {
          selected.action();
          onClose();
        }
      }
    },
    [isOpen, filteredItems, selectedIndex, onClose]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/60 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: -12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -12 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-xl rounded-2xl glass-hud overflow-hidden border border-black/[0.1] dark:border-white/[0.12] shadow-2xl flex flex-col max-h-[75vh]"
        >
          {/* Top Search Input Bar */}
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08]">
            <Search className="w-4 h-4 text-stone-400 dark:text-zinc-500 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedIndex(0);
              }}
              placeholder="Search venues, switch personas, navigate, or run actions..."
              className="w-full bg-transparent text-sm font-medium text-stone-900 dark:text-zinc-100 placeholder-stone-400 dark:placeholder-zinc-500 focus:outline-none"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="text-[11px] font-mono text-stone-400 dark:text-zinc-500 hover:text-stone-700 dark:hover:text-zinc-200 px-1.5 py-0.5 rounded"
              >
                Clear
              </button>
            )}
            <kbd className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-stone-400 dark:text-zinc-500 bg-stone-100 dark:bg-obsidian-850 rounded border border-black/[0.08] dark:border-white/[0.08]">
              ESC
            </kbd>
          </div>

          {/* Results List */}
          <div className="flex-1 overflow-y-auto p-2 divide-y divide-black/[0.04] dark:divide-white/[0.04]">
            {filteredItems.length === 0 ? (
              <div className="py-12 text-center space-y-1.5 text-xs text-stone-400 dark:text-zinc-500">
                <p className="font-medium text-stone-600 dark:text-zinc-400">No matching commands or venues</p>
                <p>Try searching for a Bengaluru cafe, persona name, or navigation page.</p>
              </div>
            ) : (
              filteredItems.map((item, idx) => {
                const Icon = item.icon;
                const isSelected = idx === selectedIndex;

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      item.action();
                      onClose();
                    }}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all text-xs ${
                      isSelected
                        ? 'bg-emerald-500/10 text-emerald-950 dark:text-emerald-100 ring-1 ring-emerald-500/30'
                        : 'hover:bg-stone-100/60 dark:hover:bg-obsidian-850/60 text-stone-700 dark:text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 pr-3">
                      <div
                        className={`p-2 rounded-lg shrink-0 ${
                          isSelected
                            ? 'bg-emerald-500 text-white'
                            : 'bg-stone-100 dark:bg-obsidian-800 text-stone-500 dark:text-zinc-400'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-stone-900 dark:text-zinc-100 truncate flex items-center gap-2">
                          <span>{item.label}</span>
                          <span className="text-[10px] font-normal text-stone-400 dark:text-zinc-500 uppercase">
                            • {item.category}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-400 dark:text-zinc-500 truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.badge && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-stone-100 dark:bg-obsidian-800 text-stone-500 dark:text-zinc-400 border border-black/[0.04] dark:border-white/[0.06]">
                          {item.badge}
                        </span>
                      )}
                      {isSelected && (
                        <CornerDownLeft className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer Guide Strip */}
          <div className="px-4 py-2.5 bg-stone-50/80 dark:bg-obsidian-950/80 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between text-[11px] text-stone-400 dark:text-zinc-500 font-mono">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <ArrowUpDown className="w-3 h-3" /> Navigate
              </span>
              <span className="flex items-center gap-1">
                <CornerDownLeft className="w-3 h-3" /> Select
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Command className="w-3 h-3" /> + K to open anytime
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default CommandPalette;
