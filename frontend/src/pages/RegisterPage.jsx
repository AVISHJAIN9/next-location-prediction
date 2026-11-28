import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import GeoCanvasBackdrop from '../components/auth/GeoCanvasBackdrop';
import {
  User,
  Mail,
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  Hexagon,
  Sparkles,
  ShieldCheck,
  Zap,
  Database,
} from 'lucide-react';

export const RegisterPage = () => {
  const { register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!name || !email || !password) {
      setFormError('Please complete all fields.');
      return;
    }

    if (password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }

    try {
      setLoading(true);
      await register(name, email, password);
      addToast('Local account created successfully!', 'success');
      navigate('/predict');
    } catch (err) {
      setFormError(err.message || 'Registration failed. Email may already exist.');
    } finally {
      setLoading(false);
    }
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
              Provision Local Identity & Privacy.
            </h1>
            <p className="text-sm text-zinc-400 font-normal leading-relaxed max-w-lg">
              Create a cryptographic local identity. Check-in histories and trajectory embeddings are stored strictly inside your local SQLite instance with zero cloud egress.
            </p>
          </div>

          {/* 3-Pill Live Capability Strip */}
          <div className="flex items-center gap-2.5 pt-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/[0.08] text-[11px] font-mono text-zinc-300">
              <Database className="w-3 h-3 text-emerald-400" /> Local SQLite WAL Storage
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/[0.08] text-[11px] font-mono text-zinc-300">
              <ShieldCheck className="w-3 h-3 text-cyan-400" /> DPDP Act 2023 Compliant
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/[0.08] text-[11px] font-mono text-zinc-300">
              <Zap className="w-3 h-3 text-emerald-400" /> Sub-50ms Offline Inferences
            </span>
          </div>
        </div>
      </div>

      {/* =========================================================================
          RIGHT 5 COLUMNS: REGISTRATION STUDIO PANEL
          ========================================================================= */}
      <div className="lg:col-span-5 flex flex-col justify-center px-6 sm:px-12 xl:px-16 py-12 overflow-y-auto z-10 glass-panel">
        <div className="max-w-md w-full mx-auto space-y-8">
          {/* Header */}
          <div className="space-y-2">
            <div className="lg:hidden inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-mono mb-3">
              <Hexagon className="w-3.5 h-3.5" /> GeoPulse Engine
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-stone-950 dark:text-white">
              Create Local Account
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-zinc-400">
              Set up your profile to start logging check-ins and generating next-location predictions.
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
                Full Name
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400 dark:text-zinc-500">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Tanvi Rao"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-50 dark:bg-obsidian-900 text-stone-900 dark:text-zinc-100 placeholder-stone-400 dark:placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 transition-all font-medium"
                />
              </div>
            </div>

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
                  placeholder="name@domain.local"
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
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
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
              {loading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <span>Create Account</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>

          {/* Toggle to Login */}
          <div className="text-center text-xs text-stone-500 dark:text-zinc-500">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Sign In
            </Link>
          </div>

          {/* Localhost Storage Assurance */}
          <div className="p-3.5 rounded-xl border border-black/[0.06] dark:border-white/[0.06] bg-stone-50/60 dark:bg-obsidian-900/40 text-[11px] text-stone-500 dark:text-zinc-400 flex items-start gap-2.5">
            <Database className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              <strong>Zero Cloud Egress:</strong> Passwords are cryptographically salted with bcrypt and saved strictly inside <code className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">backend/next_location.db</code>.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
