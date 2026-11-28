import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  Sparkles,
  ChevronRight,
  ChevronLeft,
  X,
  Play,
  Pause,
  MapPin,
  Dna,
  ShieldCheck,
  TrendingUp,
  BarChart3,
  CheckCircle2,
} from 'lucide-react';

const TOUR_STEPS = [
  {
    step: 1,
    title: '3D GPU Mobility History & Commute Replay',
    route: '/map',
    targetPersona: 'Aarav',
    icon: MapPin,
    description:
      'Explore historical check-ins across 3D Bengaluru buildings with Deck.gl TripsLayer neon trails, playback scrubbing, and live GPS streams.',
    badge: '3D WebGL /map',
  },
  {
    step: 2,
    title: 'Mobility DNA & Circadian Intelligence',
    route: '/insights',
    targetPersona: 'Aarav',
    icon: Dna,
    description:
      '7×24 living rhythm matrix, Shannon entropy predictability score, and interactive SVG Origin→Destination transition flow ribbons.',
    badge: 'Analytics /insights',
  },
  {
    step: 3,
    title: 'DPDP 2023 Privacy Vault & Consent Gate',
    route: '/privacy',
    targetPersona: 'Priya',
    icon: ShieldCheck,
    description:
      'Local-first granular privacy controls, 100% consent gate, real-time pseudonymized data preview, and one-click data deletion.',
    badge: 'Privacy /privacy',
  },
  {
    step: 4,
    title: '3D Spatial Intelligence Studio & Model Duel',
    route: '/predict',
    targetPersona: 'Aarav',
    icon: Sparkles,
    description:
      'Physical 3D extruded H3 confidence towers, parabolic flight arcs, Click-to-Teleport counterfactual simulator, and side-by-side v1.0 vs v2.0 duel.',
    badge: 'AI Studio /predict',
  },
  {
    step: 5,
    title: 'Mission-Control SLA & Telemetry Dashboard',
    route: '/dashboard',
    targetPersona: 'Aarav',
    icon: BarChart3,
    description:
      'Live rolling p95 latency stream under <300ms SLA budget, semicircular PSI drift gauge, and zero-downtime model hot-swapping.',
    badge: 'Telemetry /dashboard',
  },
];

export const PresentationTour = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { demoUsers, switchDemoUser } = useAuth();
  const { addToast } = useToast();

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [autoPlayCountdown, setAutoPlayCountdown] = useState(14); // 14 seconds per step
  const autoPlayTimerRef = useRef(null);

  const step = TOUR_STEPS[currentStepIndex];

  // Execute step action (switch persona and navigate)
  const executeStep = useCallback(
    async (stepIndex) => {
      const targetStep = TOUR_STEPS[stepIndex];
      if (!targetStep) return;

      // 1. Switch Demo Persona if target differs
      if (demoUsers && demoUsers.length > 0 && targetStep.targetPersona) {
        const matchingUser = demoUsers.find((u) =>
          u.name.toLowerCase().includes(targetStep.targetPersona.toLowerCase())
        );
        if (matchingUser) {
          try {
            await switchDemoUser(matchingUser.id);
          } catch (e) {
            // silent fail
          }
        }
      }

      // 2. Navigate to destination route
      navigate(targetStep.route);
      setAutoPlayCountdown(14);
    },
    [demoUsers, switchDemoUser, navigate]
  );

  // Jump to next step
  const handleNext = () => {
    if (currentStepIndex < TOUR_STEPS.length - 1) {
      const nextIdx = currentStepIndex + 1;
      setCurrentStepIndex(nextIdx);
      executeStep(nextIdx);
    } else {
      addToast('Guided Product Tour Complete! Explore freely.', 'success');
      onClose();
    }
  };

  // Jump to prev step
  const handlePrev = () => {
    if (currentStepIndex > 0) {
      const prevIdx = currentStepIndex - 1;
      setCurrentStepIndex(prevIdx);
      executeStep(prevIdx);
    }
  };

  // Auto-play interval
  useEffect(() => {
    if (isOpen && isAutoPlaying) {
      autoPlayTimerRef.current = setInterval(() => {
        setAutoPlayCountdown((prev) => {
          if (prev <= 1) {
            handleNext();
            return 14;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (autoPlayTimerRef.current) clearInterval(autoPlayTimerRef.current);
    }

    return () => {
      if (autoPlayTimerRef.current) clearInterval(autoPlayTimerRef.current);
    };
  }, [isOpen, isAutoPlaying, currentStepIndex]);

  // When tour opens, execute first step
  useEffect(() => {
    if (isOpen) {
      setCurrentStepIndex(0);
      executeStep(0);
    } else {
      setIsAutoPlaying(false);
    }
  }, [isOpen]);

  // Handle ESC key to exit tour
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const StepIcon = step.icon;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[999] pointer-events-auto max-w-2xl w-[94vw] sm:w-[580px]">
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 30, scale: 0.95 }}
        className="glass-hud backdrop-blur-3xl rounded-3xl border border-emerald-500/30 p-3 sm:p-4 shadow-2xl space-y-3 bg-stone-950/85"
      >
        {/* Top Control Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-emerald-400">
              Guided Tour · Step {step.step} of {TOUR_STEPS.length}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-stone-300 font-mono text-[9px] border border-white/[0.08]">
              {step.badge}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {/* Auto-Play Toggle */}
            <button
              onClick={() => setIsAutoPlaying((prev) => !prev)}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold transition-all ${
                isAutoPlaying
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
              title={isAutoPlaying ? 'Pause Auto-Play' : 'Start 14s Auto-Play'}
            >
              {isAutoPlaying ? (
                <>
                  <Pause className="w-3 h-3" />
                  <span>{autoPlayCountdown}s</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3" />
                  <span>Auto-Play</span>
                </>
              )}
            </button>

            {/* Exit Tour */}
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-white/[0.06] transition-colors"
              title="Exit Tour (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Step Narrative Content */}
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 shrink-0 mt-0.5">
            <StepIcon className="w-5 h-5" />
          </div>

          <div className="space-y-1 min-w-0 flex-1">
            <div className="font-display font-bold text-sm sm:text-base text-stone-100 leading-tight">
              {step.title}
            </div>
            <p className="text-xs text-stone-300 dark:text-stone-300 leading-relaxed font-sans">
              {step.description}
            </p>
          </div>
        </div>

        {/* Bottom Step Dots & Navigation Buttons */}
        <div className="flex items-center justify-between pt-1 border-t border-white/[0.06]">
          {/* 5 Step Progress Dots */}
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.step}
                onClick={() => {
                  setCurrentStepIndex(idx);
                  executeStep(idx);
                }}
                className={`h-1.5 rounded-full transition-all ${
                  idx === currentStepIndex
                    ? 'w-6 bg-emerald-400 shadow-sm'
                    : idx < currentStepIndex
                    ? 'w-2 bg-emerald-600'
                    : 'w-2 bg-white/[0.15]'
                }`}
                title={`Jump to Step ${s.step}: ${s.title}`}
              />
            ))}
          </div>

          {/* Prev / Next Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={handlePrev}
              disabled={currentStepIndex === 0}
              className="flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-mono font-bold text-stone-400 hover:text-stone-200 disabled:opacity-30 hover:bg-white/[0.04] transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>

            <button
              onClick={handleNext}
              className="flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-mono font-bold bg-emerald-500 hover:bg-emerald-400 text-stone-950 transition-all shadow-hud-emerald"
            >
              <span>{currentStepIndex === TOUR_STEPS.length - 1 ? 'Finish' : 'Next'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default PresentationTour;
