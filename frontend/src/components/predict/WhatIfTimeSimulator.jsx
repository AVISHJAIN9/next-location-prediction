import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Clock,
  Calendar,
  Sun,
  Moon,
  Sunset,
  Sunrise,
  Sparkles,
  RotateCcw,
  Sliders,
  Play,
  Pause,
} from 'lucide-react';

const WEEKDAYS = [
  { label: 'M', dayIndex: 1, title: 'Monday' },
  { label: 'T', dayIndex: 2, title: 'Tuesday' },
  { label: 'W', dayIndex: 3, title: 'Wednesday' },
  { label: 'T', dayIndex: 4, title: 'Thursday' },
  { label: 'F', dayIndex: 5, title: 'Friday' },
  { label: 'S', dayIndex: 6, title: 'Saturday' },
  { label: 'S', dayIndex: 0, title: 'Sunday' },
];

const PRESETS = [
  { id: 'now', label: 'Live Now', icon: Sparkles, getTimestamp: () => '' },
  {
    id: 'mon_morning',
    label: 'Mon 08:30 (Commute)',
    icon: Sunrise,
    getTimestamp: () => {
      const d = new Date();
      d.setDate(d.getDate() + ((1 + 7 - d.getDay()) % 7 || 7));
      d.setHours(8, 30, 0, 0);
      return d.toISOString().slice(0, 16);
    },
  },
  {
    id: 'wed_lunch',
    label: 'Wed 13:00 (Lunch)',
    icon: Sun,
    getTimestamp: () => {
      const d = new Date();
      d.setDate(d.getDate() + ((3 + 7 - d.getDay()) % 7 || 7));
      d.setHours(13, 0, 0, 0);
      return d.toISOString().slice(0, 16);
    },
  },
  {
    id: 'fri_evening',
    label: 'Fri 19:30 (Evening)',
    icon: Sunset,
    getTimestamp: () => {
      const d = new Date();
      d.setDate(d.getDate() + ((5 + 7 - d.getDay()) % 7 || 7));
      d.setHours(19, 30, 0, 0);
      return d.toISOString().slice(0, 16);
    },
  },
  {
    id: 'sun_weekend',
    label: 'Sun 10:00 (Weekend)',
    icon: CoffeeIcon,
    getTimestamp: () => {
      const d = new Date();
      d.setDate(d.getDate() + ((0 + 7 - d.getDay()) % 7 || 7));
      d.setHours(10, 0, 0, 0);
      return d.toISOString().slice(0, 16);
    },
  },
];

// 24-Hour Day Sweep Animation Keyframes
const SWEEP_STEPS = [
  { hour: 7, label: '07:00 Morning Commute' },
  { hour: 10, label: '10:00 Workplace Peak' },
  { hour: 13, label: '13:00 Lunch Rush' },
  { hour: 17, label: '17:00 Evening Commute' },
  { hour: 20, label: '20:00 Leisure & Dining' },
  { hour: 23, label: '23:00 Night Rest' },
];

function CoffeeIcon(props) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      stroke="currentColor"
      strokeWidth="2"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M17 8h1a4 4 0 1 1 0 8h-1" />
      <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
      <line x1="6" y1="2" x2="6" y2="4" />
      <line x1="10" y1="2" x2="10" y2="4" />
      <line x1="14" y1="2" x2="14" y2="4" />
    </svg>
  );
}

export const WhatIfTimeSimulator = ({ timestamp, onChangeTimestamp, onRunInference }) => {
  const [selectedHour, setSelectedHour] = useState(() => {
    if (timestamp) {
      return new Date(timestamp).getHours();
    }
    return new Date().getHours();
  });

  const [selectedDay, setSelectedDay] = useState(() => {
    if (timestamp) {
      return new Date(timestamp).getDay();
    }
    return new Date().getDay();
  });

  const [activePreset, setActivePreset] = useState('now');
  const [isSweeping, setIsSweeping] = useState(false);
  const [sweepIndex, setSweepIndex] = useState(0);

  const debounceTimerRef = useRef(null);
  const sweepIntervalRef = useRef(null);

  // Sync internal hour & day when external timestamp changes
  useEffect(() => {
    if (!timestamp) {
      setActivePreset('now');
      const now = new Date();
      setSelectedHour(now.getHours());
      setSelectedDay(now.getDay());
    } else {
      const d = new Date(timestamp);
      setSelectedHour(d.getHours());
      setSelectedDay(d.getDay());
    }
  }, [timestamp]);

  // Debounced trigger to invoke parent timestamp change & re-prediction
  const triggerDebouncedChange = useCallback(
    (newTimestamp) => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        onChangeTimestamp(newTimestamp);
        if (onRunInference) {
          onRunInference(newTimestamp);
        }
      }, 250);
    },
    [onChangeTimestamp, onRunInference]
  );

  const handleHourChange = (newHour) => {
    if (isSweeping) stopSweep();
    setSelectedHour(newHour);
    setActivePreset('custom');

    const base = timestamp ? new Date(timestamp) : new Date();
    base.setHours(newHour, 0, 0, 0);
    const isoString = base.toISOString().slice(0, 16);
    triggerDebouncedChange(isoString);
  };

  const handleDayChange = (targetDay) => {
    if (isSweeping) stopSweep();
    setSelectedDay(targetDay);
    setActivePreset('custom');

    const base = timestamp ? new Date(timestamp) : new Date();
    const currentDay = base.getDay();
    const diff = (targetDay + 7 - currentDay) % 7;
    base.setDate(base.getDate() + (diff === 0 && timestamp ? 0 : diff || 7));
    base.setHours(selectedHour, 0, 0, 0);

    const isoString = base.toISOString().slice(0, 16);
    triggerDebouncedChange(isoString);
  };

  const handleSelectPreset = (preset) => {
    if (isSweeping) stopSweep();
    setActivePreset(preset.id);
    const newTs = preset.getTimestamp();
    onChangeTimestamp(newTs);
    if (onRunInference) {
      onRunInference(newTs);
    }
  };

  // 24-Hour Day Sweep Automation Loop
  const stopSweep = useCallback(() => {
    setIsSweeping(false);
    if (sweepIntervalRef.current) {
      clearInterval(sweepIntervalRef.current);
      sweepIntervalRef.current = null;
    }
  }, []);

  const startSweep = useCallback(() => {
    setIsSweeping(true);
    let currentIdx = 0;

    const executeSweepStep = (idx) => {
      setSweepIndex(idx);
      const step = SWEEP_STEPS[idx];
      setSelectedHour(step.hour);

      const base = timestamp ? new Date(timestamp) : new Date();
      base.setHours(step.hour, 0, 0, 0);
      const isoString = base.toISOString().slice(0, 16);

      onChangeTimestamp(isoString);
      if (onRunInference) {
        onRunInference(isoString);
      }
    };

    // Execute first step immediately
    executeSweepStep(currentIdx);

    // Advance step every 2.2 seconds
    sweepIntervalRef.current = setInterval(() => {
      currentIdx = (currentIdx + 1) % SWEEP_STEPS.length;
      executeSweepStep(currentIdx);
    }, 2200);
  }, [timestamp, onChangeTimestamp, onRunInference]);

  const toggleSweep = () => {
    if (isSweeping) {
      stopSweep();
    } else {
      startSweep();
    }
  };

  useEffect(() => {
    return () => {
      if (sweepIntervalRef.current) clearInterval(sweepIntervalRef.current);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  // Formatted display time
  const displayTime = timestamp
    ? new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : `${String(selectedHour).padStart(2, '0')}:00 (Live)`;

  const dayNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const displayDayName = dayNames[selectedDay];

  return (
    <div className="glass-hud rounded-2xl border border-black/[0.08] dark:border-white/[0.08] p-3 shadow-2xl space-y-2.5 max-w-xl w-full">
      {/* Header Strip with Live Value Readout & 24h Day Sweep Trigger */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
            <Clock className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="font-display font-bold text-xs text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
              <span>What-If Temporal Scenario</span>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            </span>
            <span className="text-[10px] font-mono text-stone-400">
              {isSweeping
                ? `Day Sweep Active: ${SWEEP_STEPS[sweepIndex].label}`
                : 'Drag hour slider or sweep 24h to morph 3D towers'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Animate Day (24h Sweep) Play/Pause Button */}
          <button
            type="button"
            onClick={toggleSweep}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-mono font-bold transition-all border ${
              isSweeping
                ? 'bg-emerald-500 text-white border-emerald-400 shadow-hud-emerald animate-pulse'
                : 'bg-stone-100 dark:bg-stone-800/80 border-black/[0.04] dark:border-white/[0.06] text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
            title="Step through diurnal rhythm every 2.2s (07:00 -> 10:00 -> 13:00 -> 17:00 -> 20:00 -> 23:00)"
          >
            {isSweeping ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 text-emerald-500" />}
            <span className="hidden sm:inline">{isSweeping ? 'Pause Sweep' : 'Animate Day'}</span>
          </button>

          {/* Current Time Badge */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-stone-100 dark:bg-stone-800/80 border border-black/[0.04] dark:border-white/[0.06] text-xs font-mono font-bold text-stone-900 dark:text-stone-100">
            <span className="text-amber-500">{displayDayName}</span>
            <span className="opacity-40">·</span>
            <span>{displayTime}</span>
          </div>
        </div>
      </div>

      {/* Preset Scenario Quick Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
        {PRESETS.map((p) => {
          const Icon = p.icon;
          const isSelected = activePreset === p.id && !isSweeping;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectPreset(p)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[10px] font-mono whitespace-nowrap transition-all border shrink-0 ${
                isSelected
                  ? 'bg-amber-500 text-white font-bold border-amber-400 shadow-sm'
                  : 'bg-stone-50 dark:bg-stone-950/60 border-black/[0.04] dark:border-white/[0.06] text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{p.label}</span>
            </button>
          );
        })}
      </div>

      {/* Interactive 24-Hour Range Scrubber & Weekday Pills */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 border-t border-black/[0.04] dark:border-white/[0.04] items-center">
        {/* 24-Hour Track (sm:col-span-8) */}
        <div className="sm:col-span-8 space-y-1">
          <div className="flex items-center justify-between text-[9px] font-mono text-stone-400 px-0.5">
            <span>00:00 Night</span>
            <span>12:00 Noon</span>
            <span>23:00 Night</span>
          </div>
          <div className="relative flex items-center h-4">
            <input
              type="range"
              min={0}
              max={23}
              value={selectedHour}
              onChange={(e) => handleHourChange(Number(e.target.value))}
              className="w-full h-1.5 bg-stone-200 dark:bg-stone-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
          </div>
        </div>

        {/* M T W T F S S Weekday Pills (sm:col-span-4) */}
        <div className="sm:col-span-4 flex items-center justify-between gap-0.5">
          {WEEKDAYS.map((wd) => {
            const isSelected = selectedDay === wd.dayIndex;
            return (
              <button
                key={`${wd.title}-${wd.dayIndex}`}
                type="button"
                title={wd.title}
                onClick={() => handleDayChange(wd.dayIndex)}
                className={`flex-1 py-1 rounded-lg text-center text-[10px] font-mono font-bold transition-all ${
                  isSelected
                    ? 'bg-emerald-500 text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800/60 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
              >
                {wd.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default WhatIfTimeSimulator;
