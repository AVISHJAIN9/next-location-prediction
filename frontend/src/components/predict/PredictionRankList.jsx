import React from 'react';
import { motion } from 'framer-motion';
import { getCategoryColor } from '../map/mapUtils';
import AnimatedNumber from '../common/AnimatedNumber';
import { Trophy, ChevronRight, Navigation, Sparkles } from 'lucide-react';

export const PredictionRankList = ({
  predictions = [],
  selectedPlaceId,
  hoveredPlaceId,
  onSelectPrediction,
  onHoverPrediction,
}) => {
  if (predictions.length === 0) {
    return (
      <div className="p-6 text-center text-xs font-mono text-stone-400 glass-hud rounded-2xl border border-black/[0.08] dark:border-white/[0.08]">
        No ranked destinations to display.
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between px-1 text-xs">
        <span className="font-display font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
          <span>Ranked Destinations</span>
        </span>
        <span className="text-[10px] font-mono text-stone-400">
          Softmax Probability Calibrated
        </span>
      </div>

      <motion.div layout className="space-y-2">
        {predictions.map((p, idx) => {
          const rank = idx + 1;
          const isSelected = selectedPlaceId === p.place_id;
          const isHovered = hoveredPlaceId === p.place_id;
          const catColor = getCategoryColor(p.category);
          const probPercent = p.prob * 100;
          const isTop1 = rank === 1;

          return (
            <motion.div
              layout
              key={p.place_id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: idx * 0.04 }}
              onClick={() => onSelectPrediction && onSelectPrediction(p)}
              onMouseEnter={() => onHoverPrediction && onHoverPrediction(p.place_id)}
              onMouseLeave={() => onHoverPrediction && onHoverPrediction(null)}
              className={`p-3 rounded-2xl border cursor-pointer transition-all duration-150 space-y-2 backdrop-blur-xl ${
                isSelected
                  ? 'bg-emerald-500/15 border-emerald-500/40 shadow-hud-emerald ring-1 ring-emerald-500/30 text-stone-900 dark:text-stone-100'
                  : isHovered
                  ? 'bg-stone-100/90 dark:bg-stone-800/90 border-black/15 dark:border-white/15'
                  : isTop1
                  ? 'bg-white/80 dark:bg-stone-900/80 border-emerald-500/30 shadow-xs'
                  : 'bg-white/70 dark:bg-stone-900/60 border-black/[0.06] dark:border-white/[0.06] hover:bg-stone-50 dark:hover:bg-stone-800/40'
              }`}
            >
              {/* Card Header: Rank, Name, Category */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-xl flex items-center justify-center font-mono font-extrabold text-xs shrink-0 ${
                      isTop1
                        ? 'bg-emerald-500 text-white shadow-hud-emerald'
                        : rank <= 3
                        ? 'bg-stone-800 dark:bg-stone-100 text-white dark:text-stone-900'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    {isTop1 ? <Trophy className="w-3.5 h-3.5" /> : `#${rank}`}
                  </div>

                  <div className="min-w-0">
                    <h4 className="text-xs font-display font-bold text-stone-900 dark:text-stone-100 truncate">
                      {p.name}
                    </h4>
                    <div className="flex items-center gap-2 text-[10px] text-stone-400 pt-0.5">
                      <span
                        className="font-mono font-bold px-1.5 py-0.2 rounded-full"
                        style={{
                          backgroundColor: `${catColor}15`,
                          color: catColor,
                          border: `1px solid ${catColor}30`,
                        }}
                      >
                        {p.category}
                      </span>
                      <span className="flex items-center gap-0.5 font-mono">
                        <Navigation className="w-3 h-3 text-stone-400" />
                        {p.distance_km} km
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                    <AnimatedNumber value={probPercent} decimals={1} suffix="%" />
                  </span>
                </div>
              </div>

              {/* Probability Progress Bar */}
              <div className="w-full bg-stone-100 dark:bg-stone-800/80 h-1.5 rounded-full overflow-hidden">
                <motion.div
                  className={`h-full rounded-full ${
                    isTop1
                      ? 'bg-gradient-to-r from-emerald-500 to-cyan-500'
                      : 'bg-emerald-500/80'
                  }`}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, Math.max(5, probPercent))}%` }}
                  transition={{ duration: 0.4, ease: 'easeOut' }}
                />
              </div>

              {/* Explanations preview pill */}
              {p.explanations && p.explanations.length > 0 && (
                <div className="flex items-center justify-between text-[10px] text-stone-400 pt-1 border-t border-black/[0.04] dark:border-white/[0.04] font-mono">
                  <span className="truncate max-w-[210px]">
                    Top factor: <strong className="text-stone-700 dark:text-stone-300 font-sans">{p.explanations[0].label}</strong>
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-0.5">
                    SHAP
                    <ChevronRight className="w-3 h-3" />
                  </span>
                </div>
              )}
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
};

export default PredictionRankList;
