import React, { useState, useEffect, useMemo } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import DemoUserSwitcher from './DemoUserSwitcher';
import CommandPalette from './CommandPalette';
import PresentationTour from './PresentationTour';
import ApiWiretapDrawer from './ApiWiretapDrawer';
import ToastContainer from '../common/ToastContainer';
import PageTransition from '../common/PageTransition';
import api from '../../services/api';
import {
  MapPin,
  Sparkles,
  BarChart3,
  ShieldCheck,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  Search,
  Activity,
  Terminal,
  ChevronLeft,
  ChevronRight,
  Hexagon,
  Dna,
} from 'lucide-react';

const NAV_ITEMS = [
  { path: '/map', label: 'History Map', shortLabel: 'Map', icon: MapPin },
  { path: '/insights', label: 'Mobility DNA', shortLabel: 'DNA', icon: Dna },
  { path: '/predict', label: 'Prediction Studio', shortLabel: 'Predict', icon: Sparkles },
  { path: '/dashboard', label: 'Model Telemetry', shortLabel: 'Metrics', icon: BarChart3 },
  { path: '/privacy', label: 'Privacy Vault', shortLabel: 'Privacy', icon: ShieldCheck },
];

export const AppLayout = ({ children }) => {
  const { user, consent, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [railExpanded, setRailExpanded] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [presentationTourOpen, setPresentationTourOpen] = useState(false);
  const [wiretapOpen, setWiretapOpen] = useState(false);
  const [backendStatus, setBackendStatus] = useState('checking'); // 'healthy' | 'offline' | 'checking'
  const [backendLatency, setBackendLatency] = useState(null);

  // Dynamic user city and anchor coordinates for top HUD
  const userCity = useMemo(() => {
    if (!user) return { name: 'NEW YORK (NYC)', coords: '40.7128°N 74.0060°W' };
    const name = user.name || '';
    if (name.startsWith('NYC') || user.city === 'NYC') {
      return { name: 'NEW YORK (NYC)', coords: '40.7128°N 74.0060°W' };
    }
    if (name.startsWith('TKY') || user.city === 'TKY' || user.city === 'Tokyo') {
      return { name: 'TOKYO (TKY)', coords: '35.6762°N 139.6503°E' };
    }
    return { name: user.city || 'NEW YORK (NYC)', coords: '40.7128°N 74.0060°W' };
  }, [user]);

  // Poll backend health and measure ping latency
  useEffect(() => {
    let mounted = true;
    const checkHealth = async () => {
      const t0 = performance.now();
      try {
        const res = await api.getHealth();
        const elapsed = Math.round(performance.now() - t0);
        if (mounted) {
          setBackendStatus(res.status === 'healthy' ? 'healthy' : 'degraded');
          setBackendLatency(elapsed);
        }
      } catch (err) {
        if (mounted) {
          setBackendStatus('offline');
          setBackendLatency(null);
        }
      }
    };

    checkHealth();
    const interval = setInterval(checkHealth, 15000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  // Global Cmd+K / Ctrl+K and Cmd+J / Ctrl+J keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
      if ((e.metaKey || e.ctrlKey) && (e.key === 'j' || e.key === 'J')) {
        e.preventDefault();
        setWiretapOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Full-bleed map pages (History Map & Prediction Studio) get zero outer padding
  const isFullBleed = location.pathname === '/map' || location.pathname === '/predict';

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-stone-100 dark:bg-obsidian-950 text-stone-900 dark:text-zinc-100">
      {/* Toast Notification Container */}
      <ToastContainer />

      {/* Global Command Palette */}
      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onStartTour={() => setPresentationTourOpen(true)}
      />

      {/* Guided Presentation Director Tour */}
      <PresentationTour
        isOpen={presentationTourOpen}
        onClose={() => setPresentationTourOpen(false)}
      />

      {/* Live HTTP Telemetry Wiretap Drawer (⌘J) */}
      <ApiWiretapDrawer
        isOpen={wiretapOpen}
        onClose={() => setWiretapOpen(false)}
      />

      {/* =========================================================================
          DESKTOP SLIM NAVIGATION RAIL (Collapsible from 68px to 220px)
          ========================================================================= */}
      <motion.aside
        animate={{ width: railExpanded ? 220 : 68 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="hidden md:flex flex-col h-full border-r border-black/[0.08] dark:border-white/[0.08] glass-panel shrink-0 z-30 select-none relative"
      >
        {/* Brand Hexagon Mark */}
        <div className="h-14 flex items-center px-4 justify-between border-b border-black/[0.06] dark:border-white/[0.06]">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Hexagon className="w-5 h-5 fill-emerald-500/20 stroke-emerald-500" />
            </div>
            {railExpanded && (
              <motion.div
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.15 }}
                className="whitespace-nowrap"
              >
                <div className="font-display font-bold text-sm tracking-tight text-stone-950 dark:text-white">
                  GeoPulse
                </div>
                <div className="text-[10px] font-mono text-stone-400 dark:text-zinc-500">
                  Spatial Engine v2.0
                </div>
              </motion.div>
            )}
          </div>
        </div>

        {/* Navigation Item List */}
        <nav className="flex-1 p-2 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.path);

            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={`relative flex items-center h-10 px-3 rounded-xl text-xs font-medium transition-all group ${
                  isActive
                    ? 'text-emerald-950 dark:text-emerald-100 font-semibold'
                    : 'text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-100 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                }`}
                title={!railExpanded ? item.label : undefined}
              >
                {/* Active Pill Glider with layoutId */}
                {isActive && (
                  <motion.div
                    layoutId="activeNavPill"
                    className="absolute inset-0 rounded-xl bg-emerald-500/15 dark:bg-emerald-500/20 border border-emerald-500/30 -z-10"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  />
                )}

                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-stone-500 dark:text-zinc-400 group-hover:text-stone-900 dark:group-hover:text-zinc-200'
                  }`}
                />

                {railExpanded && (
                  <motion.span
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.15 }}
                    className="ml-3 truncate"
                  >
                    {item.label}
                  </motion.span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Rail Footer Controls */}
        <div className="p-2 border-t border-black/[0.06] dark:border-white/[0.06] space-y-1.5">
          {/* Rail Collapse / Expand Toggle */}
          <button
            onClick={() => setRailExpanded(!railExpanded)}
            className="w-full h-9 flex items-center justify-center rounded-xl text-stone-400 hover:text-stone-900 dark:text-zinc-500 dark:hover:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors"
            title={railExpanded ? 'Collapse rail' : 'Expand rail'}
          >
            {railExpanded ? (
              <div className="flex items-center gap-2 text-xs font-mono">
                <ChevronLeft className="w-4 h-4" />
                <span>Collapse</span>
              </div>
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </button>

          {/* Logout */}
          <button
            onClick={handleLogout}
            className="w-full h-9 flex items-center justify-center rounded-xl text-rose-500/80 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            title="Sign out"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {railExpanded && <span className="ml-2.5 text-xs font-medium truncate">Sign Out</span>}
          </button>
        </div>
      </motion.aside>

      {/* =========================================================================
          MAIN CONTENT VIEWPORT & TOP TELEMETRY BAR
          ========================================================================= */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative">
        {/* Slim Glassmorphic Top Header (52px) */}
        <header className="h-[52px] border-b border-black/[0.08] dark:border-white/[0.08] glass-hud px-4 flex items-center justify-between shrink-0 z-[500]">
          {/* Left: Mobile hamburger + Monospace Geo Breadcrumb */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-1.5 rounded-lg text-stone-600 dark:text-zinc-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.05]"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <div className="flex items-center gap-2 text-xs font-mono text-stone-400 dark:text-zinc-500">
              <span className="font-bold text-stone-900 dark:text-zinc-100 uppercase tracking-wider">
                {userCity.name}
              </span>
              <span className="opacity-40">//</span>
              <span className="hidden sm:inline tabular-data">{userCity.coords}</span>
            </div>
          </div>

          {/* Center: Command Palette Trigger Pill */}
          <button
            onClick={() => setCommandPaletteOpen(true)}
            className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-100/70 dark:bg-obsidian-900/70 hover:bg-stone-200/60 dark:hover:bg-obsidian-850 text-stone-400 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-100 text-xs transition-all shadow-2xs group"
          >
            <Search className="w-3.5 h-3.5 group-hover:text-emerald-500 transition-colors" />
            <span className="hidden md:inline font-sans text-stone-500 dark:text-zinc-400">
              Search or jump to...
            </span>
            <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-stone-200/80 dark:bg-obsidian-800 text-stone-600 dark:text-zinc-400 border border-black/[0.06] dark:border-white/[0.08]">
              ⌘K
            </kbd>
          </button>

          {/* Right: Heartbeat + Demo Switcher + Theme Toggle */}
          <div className="flex items-center gap-2.5">
            {/* Live Backend Heartbeat Pill */}
            <div
              className="hidden lg:flex items-center gap-2 px-2.5 py-1 rounded-xl border border-black/[0.06] dark:border-white/[0.06] bg-stone-100/60 dark:bg-obsidian-900/60 text-[11px] font-mono"
              title="FastAPI Localhost Connection Status"
            >
              <span className="relative flex h-2 w-2">
                {backendStatus === 'healthy' && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    backendStatus === 'healthy'
                      ? 'bg-emerald-500'
                      : backendStatus === 'checking'
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
                  }`}
                />
              </span>
              <span className="text-stone-500 dark:text-zinc-400 font-medium uppercase tracking-wider text-[10px]">
                {backendStatus === 'healthy' ? 'LOCAL' : 'OFFLINE'}
              </span>
              {backendLatency !== null && (
                <span className="tabular-data text-stone-400 dark:text-zinc-500 text-[10px]">
                  {backendLatency}ms
                </span>
              )}
            </div>

            {/* Live HTTP Wiretap Trigger Button (⌘J) */}
            <button
              onClick={() => setWiretapOpen((prev) => !prev)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition-all text-xs font-mono font-bold shadow-xs ${
                wiretapOpen
                  ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                  : 'border-black/[0.08] dark:border-white/[0.08] bg-stone-100/70 dark:bg-obsidian-900/70 hover:bg-stone-200/60 dark:hover:bg-obsidian-850 text-stone-600 dark:text-zinc-300'
              }`}
              title="Toggle Live HTTP Wiretap Console (⌘J)"
            >
              <Terminal className="w-3.5 h-3.5 text-emerald-500" />
              <span className="hidden xl:inline">Wiretap</span>
              <kbd className="hidden sm:inline-flex text-[9px] px-1 py-0.2 rounded bg-black/10 dark:bg-white/10 text-stone-500 dark:text-zinc-400 font-sans">
                ⌘J
              </kbd>
            </button>

            {/* Guided Tour Trigger Button */}
            <button
              onClick={() => setPresentationTourOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-mono font-bold transition-all shadow-xs"
              title="Launch 5-step Guided Product Showcase"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
              <span className="hidden lg:inline">Demo Tour</span>
            </button>

            {/* Persona Switcher Dropdown */}
            <DemoUserSwitcher />

            {/* Tactile Dark / Light Mode Switcher */}
            <button
              onClick={toggleTheme}
              className="w-8 h-8 rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-100/80 dark:bg-obsidian-900/80 hover:bg-stone-200/60 dark:hover:bg-obsidian-850 flex items-center justify-center text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-100 transition-colors shadow-2xs"
              title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              aria-label="Toggle Color Theme"
            >
              <motion.div
                key={isDark ? 'dark' : 'light'}
                initial={{ rotate: -90, scale: 0.8 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{ duration: 0.2 }}
              >
                {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-stone-700" />}
              </motion.div>
            </button>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="md:hidden glass-hud border-b border-black/[0.08] dark:border-white/[0.08] p-3 space-y-1 z-30"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname.startsWith(item.path);

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-emerald-500/15 text-emerald-950 dark:text-emerald-100 font-semibold'
                        : 'text-stone-600 dark:text-zinc-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scrollable / Full-Bleed Content Container */}
        <main
          className={`flex-1 relative ${
            isFullBleed
              ? 'p-0 overflow-hidden'
              : 'overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full'
          }`}
        >
          <PageTransition className="h-full w-full">{children}</PageTransition>
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
