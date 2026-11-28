import React from 'react';
import {
  HelpCircle,
  TrendingUp,
  TrendingDown,
  Layers,
  Cpu,
  Code2,
  ExternalLink,
} from 'lucide-react';

export const ExplanationPanel = ({ selectedPrediction, onOpenFeatureInspector }) => {
  if (!selectedPrediction) {
    return (
      <div className="glass-hud rounded-2xl border border-black/[0.08] dark:border-white/[0.08] p-6 text-center text-xs font-mono text-stone-400">
        Select a predicted destination to inspect SHAP feature impact drivers.
      </div>
    );
  }

  const explanations = selectedPrediction.explanations || [];

  return (
    <div className="glass-hud rounded-2xl border border-black/[0.08] dark:border-white/[0.08] p-4 shadow-sm space-y-3.5">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.06] pb-2.5">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
            <HelpCircle className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-display font-bold text-stone-900 dark:text-stone-100">
              SHAP Explainability Waterfall
            </h4>
            <span className="text-[10px] font-mono text-stone-400 truncate block max-w-[200px]">
              Feature Attribution for {selectedPrediction.name}
            </span>
          </div>
        </div>

        <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-lg border border-emerald-500/20">
          {(selectedPrediction.prob * 100).toFixed(1)}% prob
        </span>
      </div>

      {/* Diverging Feature Impact Waterfall (Center-Zero Axis) */}
      <div className="space-y-3">
        {explanations.length === 0 ? (
          <div className="text-xs font-mono text-stone-400 py-3 text-center">
            Zero feature weights recorded for this item.
          </div>
        ) : (
          explanations.map((exp, idx) => {
            const isPositive = exp.impact >= 0;
            const absImpact = Math.abs(exp.impact);
            const barWidthPercent = Math.min(100, Math.max(8, Math.round(absImpact * 220)));

            return (
              <div key={idx} className="space-y-1 text-xs">
                {/* Feature Label and Impact Values */}
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isPositive ? (
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    )}
                    <span className="font-medium text-stone-800 dark:text-stone-200 truncate">
                      {exp.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 font-mono text-[10px] shrink-0">
                    <span className="text-stone-400 bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 rounded">
                      val: {typeof exp.value === 'number' ? exp.value.toFixed(2) : String(exp.value)}
                    </span>
                    <span
                      className={`font-bold ${
                        isPositive
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isPositive ? `+${exp.impact.toFixed(2)}` : exp.impact.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Center-Zero Diverging Bar Axis */}
                <div className="relative w-full h-2 bg-stone-100 dark:bg-stone-800/80 rounded-full overflow-hidden flex">
                  {/* Left Side: Negative Impact (Right-aligned inside left 50%) */}
                  <div className="w-1/2 h-full flex justify-end">
                    {!isPositive && (
                      <div
                        className="h-full bg-rose-500 rounded-l-full transition-all duration-300"
                        style={{ width: `${barWidthPercent}%` }}
                      />
                    )}
                  </div>

                  {/* Center Hairline Axis */}
                  <div className="w-px h-full bg-stone-400 dark:bg-stone-500 z-10 shrink-0" />

                  {/* Right Side: Positive Impact (Left-aligned inside right 50%) */}
                  <div className="w-1/2 h-full flex justify-start">
                    {isPositive && (
                      <div
                        className="h-full bg-emerald-500 rounded-r-full transition-all duration-300"
                        style={{ width: `${barWidthPercent}%` }}
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 37-Feature Inspector Link Button */}
      {onOpenFeatureInspector && (
        <div className="pt-2 border-t border-black/[0.04] dark:border-white/[0.04]">
          <button
            type="button"
            onClick={onOpenFeatureInspector}
            className="w-full flex items-center justify-between text-xs font-mono font-bold text-stone-600 dark:text-stone-300 hover:text-emerald-500 transition-colors p-2 rounded-xl bg-stone-50 dark:bg-stone-950/60 border border-black/[0.04] dark:border-white/[0.04]"
          >
            <div className="flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>Inspect Full 37 ML Features Payload</span>
            </div>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export default ExplanationPanel;
