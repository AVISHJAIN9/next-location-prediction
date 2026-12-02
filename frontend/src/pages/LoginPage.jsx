import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import GeoCanvasBackdrop from '../components/auth/GeoCanvasBackdrop';
import {
  Mail,
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  Hexagon,
  Sparkles,
  ShieldCheck,
  Zap,
  Cpu,
} from 'lucide-react';

const PERSONA_DETAILS = {
  1: { archetype: 'Daily Commuter', area: 'Indiranagar' },
  2: { archetype: 'Student', area: 'Malleshwaram' },
  3: { archetype: 'Remote Dev', area: 'Koramangala' },
  4: { archetype: 'Corporate Exec', area: 'Whitefield' },
  5: { archetype: 'Cold Start', area: 'Zero History' },
};

export const LoginPage = () => {
  const { login, switchDemoUser, demoUsers } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [activePersonaId, setActivePersonaId] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!email || !password) {
      setFormError('Please enter both email and password.');
      return;
    }

    try {
      setLoading(true);
      await login(email, password);
      addToast('Authorized successfully.', 'success');
      navigate('/predict');
    } catch (err) {
      setFormError(err.message || 'Login failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoCredentialLogin = async () => {
    try {
      setEmail('aarav@demo.local');
      setPassword('password123');
      setFormError('');
      setLoading(true);
      await login('aarav@demo.local', 'password123');
      addToast('Demo session authorized successfully.', 'success');
      navigate('/predict');
    } catch (err) {
      setFormError(err.message || 'Demo login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoLogin = async (demoUserId, name) => {
    try {
      setActivePersonaId(demoUserId);
      setLoading(true);
      await switchDemoUser(demoUserId);
      addToast(`Session initialized as ${name}`, 'success');
      navigate('/predict');
    } catch (err) {
      addToast(`Persona switch failed: ${err.message}`, 'error');
    } finally {
      setLoading(false);
      setActivePersonaId(null);
    }
  };

  const getInitials = (name) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  return (
    <div className="min-h-screen w-screen grid grid-cols-1 lg:grid-cols-12 overflow-hidden bg-stone-100 dark:bg-obsidian-950 font-sans">
      {/* =========================================================================
          LEFT 7 COLUMNS: LIVING GEOSPATIAL CANVAS & EDITORIAL HERO
          ========================================================================= */}
      <div className="hidden lg:flex lg:col-span-7 flex-col relative h-full min-h-screen overflow-hidden border-r border-black/[0.08] dark:border-white/[0.08]">
        {/* Full-Bleed 60fps Living Canvas */}
        <div className="absolute inset-0">
          <GeoCanvasBackdrop />
        </div>

        {/* Editorial Overlay (Bottom-Left) */}
        <div className="relative mt-auto p-12 max-w-2xl space-y-6 pointer-events-none z-10">
          {/* Brand Mark Pill */}
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#111114]/80 backdrop-blur-xl border border-white/[0.1] text-xs font-mono text-zinc-300 shadow-xl">
            <Hexagon className="w-3.5 h-3.5 text-emerald-400 fill-emerald-400/20" />
            <span className="font-semibold text-white tracking-wide">GeoPulse</span>
            <span className="text-zinc-600">//</span>
            <span>Spatial Engine v2.0</span>
          </div>

          <div className="space-y-3">
            <h1 className="text-4xl xl:text-5xl font-display font-bold tracking-tight text-white leading-[1.1]">
              Predict Urban Movement in Real Time.
            </h1>
            <p className="text-sm text-zinc-400 font-normal leading-relaxed max-w-lg">
              Context-aware human trajectory forecasting powered by 37 spatio-temporal features, H3 resolution-8 spatial quantization, and deterministic local AI baselines.
            </p>
          </div>

          {/* 3-Pill Live Capability Strip */}
          <div className="flex items-center gap-2.5 pt-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/[0.08] text-[11px] font-mono text-zinc-300">
              <Zap className="w-3 h-3 text-emerald-400" /> 37 Spatio-Temporal Features
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/[0.08] text-[11px] font-mono text-zinc-300">
              <Sparkles className="w-3 h-3 text-cyan-400" /> H3 Hexagonal Heatmap
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/[0.08] text-[11px] font-mono text-zinc-300">
              <ShieldCheck className="w-3 h-3 text-emerald-400" /> 100% Localhost SQLite
            </span>
          </div>

          {/* Glassmorphic Metric Preview Card */}
          <div className="p-4 rounded-2xl bg-[#111114]/75 backdrop-blur-2xl border border-white/[0.08] grid grid-cols-3 gap-4 text-center max-w-md shadow-2xl">
            <div>
              <p className="text-[10px] font-mono uppercase text-zinc-500">Latency Budget</p>
              <p className="text-base font-mono font-bold text-emerald-400 mt-0.5">&lt; 300 ms SLA</p>
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase text-zinc-500">Spatial Unit</p>
              <p className="text-base font-mono font-bold text-white mt-0.5">H3 Res-8</p>
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase text-zinc-500">External Hops</p>
              <p className="text-base font-mono font-bold text-cyan-400 mt-0.5">0 Cloud APIs</p>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          RIGHT 5 COLUMNS: RAZOR-SHARP STUDIO AUTH PANEL
          ========================================================================= */}
      <div className="lg:col-span-5 flex flex-col justify-center px-6 sm:px-12 xl:px-16 py-12 overflow-y-auto z-10 glass-panel">
        <div className="max-w-md w-full mx-auto space-y-8">
          {/* Header */}
          <div className="space-y-2">
            <div className="lg:hidden inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-mono mb-3">
              <Hexagon className="w-3.5 h-3.5" /> GeoPulse Engine
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-stone-950 dark:text-white">
              Initialize Session
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-zinc-400">
              Sign in with your local account credentials or choose a pre-seeded persona.
            </p>
          </div>

          {/* Error Banner */}
          {formError && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs"
            >
              {formError}
            </motion.div>
          )}

          {/* Form */}
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400 dark:text-zinc-500">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="persona@domain.local"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-50 dark:bg-obsidian-900 text-stone-900 dark:text-zinc-100 placeholder-stone-400 dark:placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 transition-all font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400 dark:text-zinc-500">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-50 dark:bg-obsidian-900 text-stone-900 dark:text-zinc-100 placeholder-stone-400 dark:placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 transition-all font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-stone-400 dark:text-zinc-500 hover:text-stone-700 dark:hover:text-zinc-300"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-semibold text-xs transition-all shadow-xs flex items-center justify-center gap-2 disabled:opacity-50 mt-2 cursor-pointer"
            >
              {loading && !activePersonaId ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDemoCredentialLogin}
              disabled={loading}
              className="mt-3 w-full rounded-xl border border-emerald-500/20 bg-emerald-500/[0.07] px-3 py-2 text-left text-xs text-stone-600 dark:text-zinc-300 hover:bg-emerald-500/[0.12] transition-colors disabled:opacity-50"
            >
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">Demo credentials:</span>{' '}
              <span className="font-mono">aarav@demo.local</span> / <span className="font-mono">password123</span>
            </button>
          </form>

          {/* Toggle to Register */}
          <div className="text-center text-xs text-stone-500 dark:text-zinc-500">
            Don't have a local account?{' '}
            <Link
              to="/register"
              className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Create Account
            </Link>
          </div>

          {/* Divider */}
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-black/[0.08] dark:border-white/[0.08]" />
            </div>
            <div className="relative flex justify-center text-[10px] font-mono uppercase tracking-wider">
              <span className="bg-stone-100 dark:bg-obsidian-950 px-3 text-stone-400 dark:text-zinc-500">
                Or Enter With 1-Click Persona
              </span>
            </div>
          </div>

          {/* Interactive Demo Persona Deck */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {demoUsers.slice(0, 4).map((du) => {
                const meta = PERSONA_DETAILS[du.id] || { archetype: 'User', area: 'Bengaluru' };
                const isCurrentLoading = loading && activePersonaId === du.id;

                return (
                  <button
                    key={du.id}
                    onClick={() => handleQuickDemoLogin(du.id, du.name)}
                    disabled={loading}
                    className="group p-2.5 rounded-xl border border-black/[0.06] dark:border-white/[0.06] bg-stone-50/80 dark:bg-obsidian-900/60 hover:bg-stone-100 dark:hover:bg-obsidian-850 hover:border-emerald-500/40 transition-all text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-stone-200 dark:bg-obsidian-800 text-stone-700 dark:text-zinc-300 font-mono font-bold text-[10px] flex items-center justify-center shrink-0 border border-black/[0.04] dark:border-white/[0.06] group-hover:border-emerald-500/30 group-hover:bg-emerald-500/10 group-hover:text-emerald-500 transition-colors">
                        {getInitials(du.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-stone-900 dark:text-zinc-100 truncate group-hover:text-emerald-500 transition-colors">
                          {du.name}
                        </div>
                        <div className="text-[10px] font-mono text-stone-400 dark:text-zinc-500 truncate">
                          {meta.archetype} • {du.checkin_count} visits
                        </div>
                      </div>
                    </div>
                    {isCurrentLoading ? (
                      <div className="w-3.5 h-3.5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin shrink-0" />
                    ) : (
                      <ArrowRight className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-600 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Cold Start Card (Single wide card) */}
            {demoUsers.length >= 5 && (
              <button
                onClick={() => handleQuickDemoLogin(demoUsers[4].id, demoUsers[4].name)}
                disabled={loading}
                className="w-full p-2.5 rounded-xl border border-amber-500/20 bg-amber-500/5 hover:bg-amber-500/10 transition-all text-left flex items-center justify-between gap-2 group cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono font-bold text-[10px] flex items-center justify-center shrink-0 border border-amber-500/30">
                    CS
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-xs text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <span>{demoUsers[4].name}</span>
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                        Cold Start Persona
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-stone-400 dark:text-zinc-500">
                      0 check-ins • Triggers popularity fallback ranking under &lt;300ms
                    </div>
                  </div>
                </div>
                {loading && activePersonaId === demoUsers[4].id ? (
                  <div className="w-3.5 h-3.5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin shrink-0" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5 text-amber-500 group-hover:translate-x-0.5 transition-transform shrink-0" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
