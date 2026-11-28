import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  FastForward,
  RotateCcw,
  Clock,
  CloudRain,
  Thermometer,
  Layers,
  MapPin,
  Eye,
  Navigation,
} from 'lucide-react';
import { getCategoryColor } from './mapUtils';

export const TrajectoryReplayBar = ({
  checkins = [],
  currentIndex,
  onIndexChange,
  onShowAll,
  showingAll,
  followCam = true,
  onToggleFollowCam,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1); // 1 | 2 | 4
  const playTimerRef = useRef(null);

  const totalSteps = checkins.length;

  // Auto-play effect
  useEffect(() => {
    if (isPlaying) {
      const intervalMs = Math.round(1400 / speed);
      playTimerRef.current = setInterval(() => {
        onIndexChange((prev) => {
          if (prev === null || prev >= totalSteps - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, intervalMs);
    } else {
      if (playTimerRef.current) clearInterval(playTimerRef.current);
    }

    return () => {
      if (playTimerRef.current) clearInterval(playTimerRef.current);
    };
  }, [isPlaying, speed, totalSteps, onIndexChange]);

  // Mini Speed & Activity Sparkline showing check-in density and hop distance spikes
  const { sparklineLine, sparklineFill } = useMemo(() => {
    if (!checkins || checkins.length < 2) return { sparklineLine: '', sparklineFill: '' };
    const sampleCount = Math.min(checkins.length, 64);
    const step = Math.max(1, Math.floor(checkins.length / sampleCount));
    const sampled = [];
    for (let i = 0; i < checkins.length; i += step) {
      sampled.push(checkins[i]);
    }
    const values = sampled.map((c, i) => {
      if (i === 0) return 2;
      const prev = sampled[i - 1];
      const dLat = (c.lat || 0) - (prev.lat || 0);
      const dLon = (c.lon || 0) - (prev.lon || 0);
      const dist = Math.sqrt(dLat * dLat + dLon * dLon);
      return Math.min(22, Math.max(2, dist * 140));
    });

    const maxVal = Math.max(...values, 8);
    const w = 100;
    const h = 18;
    const coords = values.map((v, i) => {
      const x = ((i / (values.length - 1)) * w).toFixed(1);
      const y = (h - (v / maxVal) * (h - 3)).toFixed(1);
      return `${x},${y}`;
    });

    const linePath = `M ${coords.join(' L ')}`;
    const areaPath = `M 0,${h} L ${coords.join(' L ')} L ${w},${h} Z`;
    return { sparklineLine: linePath, sparklineFill: areaPath };
  }, [checkins]);

  if (totalSteps === 0) return null;

  const activeIdx = currentIndex !== null ? currentIndex : totalSteps - 1;
  const activeCheckin = checkins[activeIdx] || checkins[0];
  const activeColor = getCategoryColor(activeCheckin?.category);

  const handleSliderChange = (e) => {
    setIsPlaying(false);
    onIndexChange(Number(e.target.value));
  };

  const handlePrev = () => {
    setIsPlaying(false);
    if (activeIdx > 0) onIndexChange(activeIdx - 1);
  };

  const handleNext = () => {
    setIsPlaying(false);
    if (activeIdx < totalSteps - 1) onIndexChange(activeIdx + 1);
  };

  const togglePlay = () => {
    if (showingAll && currentIndex === null) {
      onIndexChange(0);
      setIsPlaying(true);
      return;
    }
    if (activeIdx >= totalSteps - 1 && !isPlaying) {
      onIndexChange(0);
    }
    setIsPlaying(!isPlaying);
  };

  const cycleSpeed = () => {
    setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1));
  };

  const formattedDate = activeCheckin?.timestamp
    ? new Date(activeCheckin.timestamp).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Unknown Time';

  const progressPercent = totalSteps > 1 ? (activeIdx / (totalSteps - 1)) * 100 : 100;

  return (
    <div className="glass-hud rounded-2xl border border-black/[0.08] dark:border-white/[0.08] p-3 sm:p-3.5 shadow-2xl space-y-2.5 max-w-3xl w-full mx-auto">
      {/* Top Readout: Active Checkin Details & Telemetry Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        {/* Left: Place & Category */}
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs"
            style={{ backgroundColor: activeColor }}
          />
          <div className="min-w-0 flex items-center gap-1.5">
            <span className="font-display font-bold text-stone-900 dark:text-stone-100 text-xs sm:text-sm truncate">
              {activeCheckin?.place_name || `Venue #${activeCheckin?.place_id}`}
            </span>
            <span
              className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full shrink-0"
              style={{
                backgroundColor: `${activeColor}20`,
                color: activeColor,
                border: `1px solid ${activeColor}40`,
              }}
            >
              {activeCheckin?.category}
            </span>
          </div>
        </div>

        {/* Right: Badges for Timestamp, Session, Weather */}
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
          <span className="flex items-center gap-1 text-stone-600 dark:text-stone-300 bg-stone-100 dark:bg-stone-800/80 px-2 py-0.5 rounded-lg border border-black/[0.04] dark:border-white/[0.06]">
            <Clock className="w-3 h-3 text-emerald-500" />
            {formattedDate}
          </span>

          {activeCheckin?.session_id && (
            <span className="text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-lg font-semibold border border-cyan-500/20">
              Sess #{activeCheckin.session_id}
            </span>
          )}

          {activeCheckin?.temperature !== null && activeCheckin?.temperature !== undefined && (
            <span className="flex items-center gap-1 text-stone-500 dark:text-stone-400 bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded-lg">
              <Thermometer className="w-3 h-3 text-amber-500" />
              {activeCheckin.temperature}°C
            </span>
          )}

          {activeCheckin?.is_raining && (
            <span className="flex items-center gap-1 text-cyan-600 dark:text-cyan-300 bg-cyan-500/15 px-2 py-0.5 rounded-lg font-semibold">
              <CloudRain className="w-3 h-3" />
              Rain
            </span>
          )}
        </div>
      </div>

      {/* Scrubber Track with Density Ticks, Hop Distance Sparkline & Progress Fill */}
      <div className="space-y-1 relative">
        {/* Pro Telemetry Sparkline */}
        {sparklineLine && (
          <div className="h-4 w-full relative overflow-hidden pointer-events-none opacity-60">
            <svg
              className="w-full h-full"
              preserveAspectRatio="none"
              viewBox="0 0 100 18"
            >
              <defs>
                <linearGradient id="sparklineGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d={sparklineFill} fill="url(#sparklineGrad)" />
              <path
                d={sparklineLine}
                fill="none"
                stroke="#10B981"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </svg>
          </div>
        )}

        <div className="relative w-full h-3 flex items-center">
          {/* Background Track with mini ticks */}
          <div className="absolute inset-x-0 h-1.5 bg-stone-200 dark:bg-stone-800 rounded-full overflow-hidden">
            {/* Glowing progress fill */}
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-full transition-all duration-75"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Visit density ticks along track (sample up to 60 ticks) */}
          <div className="absolute inset-x-0 h-2 flex justify-between pointer-events-none px-0.5">
            {Array.from({ length: Math.min(totalSteps, 48) }).map((_, i) => (
              <span
                key={i}
                className="w-0.5 h-1.5 bg-stone-400/40 dark:bg-stone-600/40 rounded-full"
              />
            ))}
          </div>

          {/* Range input slider */}
          <input
            type="range"
            min="0"
            max={totalSteps - 1}
            value={activeIdx}
            onChange={handleSliderChange}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
            title={`Step ${activeIdx + 1} of ${totalSteps}`}
          />

          {/* Draggable Thumb Indicator */}
          <div
            className="absolute h-3.5 w-3.5 rounded-full bg-white dark:bg-stone-100 border-2 border-emerald-500 shadow-md pointer-events-none -ml-1.5 transition-all duration-75"
            style={{ left: `${progressPercent}%` }}
          />
        </div>

        {/* Step Counter Sub-label */}
        <div className="flex items-center justify-between text-[10px] font-mono text-stone-400 dark:text-stone-500">
          <span>#1</span>
          <span className="font-bold text-emerald-600 dark:text-emerald-400">
            {activeIdx + 1} / {totalSteps} visits
          </span>
          <span>#{totalSteps}</span>
        </div>
      </div>

      {/* Control Buttons Dock */}
      <div className="flex items-center justify-between pt-1 border-t border-black/[0.04] dark:border-white/[0.04]">
        {/* Left Playback Buttons */}
        <div className="flex items-center gap-1.5">
          {/* Step Back */}
          <button
            onClick={handlePrev}
            disabled={activeIdx <= 0}
            className="p-1.5 rounded-xl border border-black/[0.06] dark:border-white/[0.06] hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300 disabled:opacity-40 transition-colors"
            title="Step Back (Previous Visit)"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          {/* Play / Pause Circle */}
          <button
            onClick={togglePlay}
            className={`p-2 rounded-full font-bold shadow-sm transition-all ${
              isPlaying
                ? 'bg-amber-500 text-white hover:bg-amber-600'
                : 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-hud-emerald'
            }`}
            title={isPlaying ? 'Pause replay' : 'Play replay'}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>

          {/* Step Forward */}
          <button
            onClick={handleNext}
            disabled={activeIdx >= totalSteps - 1}
            className="p-1.5 rounded-xl border border-black/[0.06] dark:border-white/[0.06] hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300 disabled:opacity-40 transition-colors"
            title="Step Forward (Next Visit)"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          {/* Speed Cycle Pill */}
          <button
            onClick={cycleSpeed}
            className="px-2 py-1 rounded-xl text-[10px] font-mono font-bold border border-black/[0.06] dark:border-white/[0.06] bg-stone-100 dark:bg-stone-800/60 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition-colors ml-1"
            title="Cycle Playback Speed (1x, 2x, 4x)"
          >
            {speed}x
          </button>
        </div>

        {/* Right Camera & Reset Buttons */}
        <div className="flex items-center gap-1.5">
          {/* Follow Camera Toggle */}
          {onToggleFollowCam && (
            <button
              onClick={() => onToggleFollowCam(!followCam)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[10px] font-mono transition-all border ${
                followCam
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                  : 'bg-stone-100 dark:bg-stone-800 border-black/[0.06] dark:border-white/[0.06] text-stone-500 dark:text-stone-400'
              }`}
              title="Smoothly center camera on active visit"
            >
              <Navigation className={`w-3 h-3 ${followCam ? 'text-emerald-500' : ''}`} />
              <span className="hidden sm:inline">Follow Cam</span>
            </button>
          )}

          {/* Show All Reset */}
          <button
            onClick={onShowAll}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[10px] font-mono font-medium transition-all border ${
              showingAll
                ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-bold border-transparent'
                : 'bg-stone-100 dark:bg-stone-800 border-black/[0.06] dark:border-white/[0.06] text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
            title="Display entire historical path"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Show All</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default TrajectoryReplayBar;
