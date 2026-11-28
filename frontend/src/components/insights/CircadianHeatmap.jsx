import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Sparkles, ArrowRight, Calendar, Zap } from 'lucide-react';
import { getCategoryColor } from '../map/mapUtils';

export const CircadianHeatmap = ({ circadianMatrix = [], maxCellCount = 1 }) => {
  const navigate = useNavigate();
  const [hoveredCell, setHoveredCell] = useState(null);
  const [selectedCell, setSelectedCell] = useState(null);

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const getCellColor = (count) => {
    if (!count || count === 0) return 'bg-white/[0.02] dark:bg-white/[0.03] border-white/[0.04]';
    const ratio = count / Math.max(1, maxCellCount);
    if (ratio > 0.65) return 'bg-emerald-500 text-stone-950 border-emerald-400 font-bold shadow-xs';
    if (ratio > 0.35) return 'bg-emerald-500/60 text-white border-emerald-500/80';
    if (ratio > 0.15) return 'bg-emerald-500/35 text-emerald-200 border-emerald-500/40';
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25';
  };

  const handleSimulateSlot = (cell) => {
    // Map matrix day index (0=Mon..6=Sun) to JS getDay() (0=Sun, 1=Mon..6=Sat)
    const jsDay = cell.dayIndex === 6 ? 0 : cell.dayIndex + 1;
    navigate(`/predict?simDay=${jsDay}&simHour=${cell.hour}`);
  };

  return (
    <div className="p-4 rounded-2xl glass-hud border border-white/[0.08] dark:border-white/[0.08] shadow-2xl space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-display font-bold text-sm text-stone-100 flex items-center gap-2">
              <span>7×24 Circadian Rhythm Matrix</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                Active Routine
              </span>
            </h3>
            <p className="text-[10px] font-mono text-stone-400">
              Check-in density by day of week and hour of day. Click any slot to simulate in 3D.
            </p>
          </div>
        </div>

        {/* Legend Ramp */}
        <div className="flex items-center gap-1.5 text-[10px] font-mono text-stone-400">
          <span>0 visits</span>
          <div className="flex items-center gap-0.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-white/[0.04] border border-white/[0.06]" />
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/20 border border-emerald-500/30" />
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/50 border border-emerald-500/60" />
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 border border-emerald-400" />
          </div>
          <span className="text-emerald-400 font-bold">{maxCellCount} max</span>
        </div>
      </div>

      {/* 7x24 Matrix Grid */}
      <div className="overflow-x-auto pb-2 no-scrollbar">
        <div className="min-w-[620px]">
          {/* Hour Labels Header (00 to 23) */}
          <div className="grid grid-cols-[40px_repeat(24,1fr)] gap-1 mb-1.5 text-[9px] font-mono text-stone-400 select-none">
            <span />
            {hours.map((h) => (
              <span key={h} className="text-center font-semibold">
                {h % 3 === 0 ? String(h).padStart(2, '0') : '·'}
              </span>
            ))}
          </div>

          {/* 7 Day Rows */}
          <div className="space-y-1">
            {circadianMatrix.map((row, dayIdx) => (
              <div
                key={days[dayIdx]}
                className="grid grid-cols-[40px_repeat(24,1fr)] gap-1 items-center"
              >
                {/* Day Label */}
                <span className="text-[10px] font-mono font-bold text-stone-400 select-none">
                  {days[dayIdx]}
                </span>

                {/* 24 Hour Tiles */}
                {row.map((cell) => {
                  const isHovered =
                    hoveredCell?.dayIndex === cell.dayIndex && hoveredCell?.hour === cell.hour;
                  const isSelected =
                    selectedCell?.dayIndex === cell.dayIndex && selectedCell?.hour === cell.hour;

                  return (
                    <button
                      key={cell.hour}
                      type="button"
                      onMouseEnter={() => setHoveredCell(cell)}
                      onMouseLeave={() => setHoveredCell(null)}
                      onClick={() => setSelectedCell(cell)}
                      className={`relative h-6 rounded-[3px] border transition-all flex items-center justify-center text-[9px] font-mono ${getCellColor(
                        cell.count
                      )} ${
                        isSelected
                          ? 'ring-2 ring-emerald-400 ring-offset-1 ring-offset-stone-950 scale-105 z-10'
                          : isHovered
                          ? 'scale-110 z-10'
                          : ''
                      }`}
                    >
                      {cell.count > 0 && cell.count >= maxCellCount * 0.5 && (
                        <span className="tabular-data font-bold opacity-90">{cell.count}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Selected / Hovered Slot Inspector & Cross-Link Pill */}
      {(hoveredCell || selectedCell) && (
        <AnimatePresence mode="wait">
          <motion.div
            key={
              selectedCell
                ? `${selectedCell.dayIndex}-${selectedCell.hour}`
                : `${hoveredCell.dayIndex}-${hoveredCell.hour}`
            }
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="p-3 rounded-xl bg-white/[0.03] dark:bg-white/[0.04] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
          >
            {(() => {
              const active = selectedCell || hoveredCell;
              const topCatColor = getCategoryColor(active.topCategory);

              return (
                <>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5 font-bold text-stone-100">
                      <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{active.dayLabel}</span>
                      <span className="text-stone-500">·</span>
                      <span className="text-amber-400">{active.hourLabel}</span>
                    </div>

                    <div className="text-stone-400">
                      Total Visits: <strong className="text-stone-200">{active.count}</strong>
                    </div>

                    {active.topCategory && (
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: topCatColor }}
                        />
                        <span className="text-stone-300">
                          Top: <strong>{active.topCategory}</strong> ({active.topCategoryCount}x)
                        </span>
                      </div>
                    )}

                    {active.dominantPlace && (
                      <div className="hidden md:block text-stone-400">
                        Venue: <strong className="text-stone-200">{active.dominantPlace}</strong>
                      </div>
                    )}
                  </div>

                  {/* 1-Click Simulate in 3D Predict Action */}
                  <button
                    onClick={() => handleSimulateSlot(active)}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold transition-all shadow-hud-emerald text-xs"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Simulate Slot in 3D Predict</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </>
              );
            })()}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
};

export default CircadianHeatmap;
