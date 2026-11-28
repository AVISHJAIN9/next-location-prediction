import React from 'react';
import { motion } from 'framer-motion';
import {
  Swords,
  CheckCircle2,
  AlertTriangle,
  Zap,
  TrendingUp,
  TrendingDown,
  Minus,
  Sparkles,
  GitCompare,
} from 'lucide-react';
import { getCategoryColor } from '../map/mapUtils';

export const ModelDuelPanel = ({
  duelResultV1,
  duelResultV2,
  selectedPlaceId,
  hoveredPlaceId,
  onSelectPrediction,
  onHoverPrediction,
}) => {
  const predsV1 = duelResultV1?.predictions || [];
  const predsV2 = duelResultV2?.predictions || [];

  const latencyV1 = duelResultV1?.latency_ms ?? 12.0;
  const latencyV2 = duelResultV2?.latency_ms ?? 15.5;

  // Compute Top-K Jaccard Overlap %
  const v1Ids = new Set(predsV1.map((p) => p.place_id || p.id));
  const v2Ids = new Set(predsV2.map((p) => p.place_id || p.id));
  const intersectionCount = [...v1Ids].filter((id) => v2Ids.has(id)).length;
  const unionCount = new Set([...v1Ids, ...v2Ids]).size;
  const overlapPct = unionCount > 0 ? Math.round((intersectionCount / unionCount) * 100) : 0;

  // Top-1 Consensus check
  const top1V1 = predsV1[0];
  const top1V2 = predsV2[0];
  const isTop1Match =
    top1V1 && top1V2 && (top1V1.place_id || top1V1.id) === (top1V2.place_id || top1V2.id);

  // Map v1 ranks for delta calculations
  const v1RankMap = new Map();
  predsV1.forEach((p, idx) => {
    v1RankMap.set(p.place_id || p.id, { rank: idx + 1, prob: p.prob || 0 });
  });

  return (
    <div className="space-y-4">
      {/* Duel Overview Card */}
      <div className="p-3 rounded-xl bg-stone-900/60 dark:bg-stone-950/60 border border-white/[0.08] dark:border-white/[0.08] space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Swords className="w-4 h-4 text-emerald-400" />
            <span className="font-display font-bold text-xs text-stone-200">
              Model Duel Telemetry
            </span>
          </div>
          <span
            className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold flex items-center gap-1 ${
              isTop1Match
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
            }`}
          >
            {isTop1Match ? (
              <>
                <CheckCircle2 className="w-3 h-3" /> Consensus on #1
              </>
            ) : (
              <>
                <AlertTriangle className="w-3 h-3" /> Divergent #1
              </>
            )}
          </span>
        </div>

        {/* 3 Metric Chips */}
        <div className="grid grid-cols-3 gap-2">
          {/* Agreement Rate */}
          <div className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06] text-center">
            <div className="text-[9px] font-mono uppercase text-stone-400 mb-0.5">Agreement</div>
            <div className="text-sm font-mono font-bold text-stone-100 tabular-data">
              {overlapPct}%
            </div>
            <div className="text-[9px] font-mono text-stone-400">Jaccard</div>
          </div>

          {/* v1.0 Latency */}
          <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-center">
            <div className="text-[9px] font-mono uppercase text-cyan-400 mb-0.5">v1.0 Markov</div>
            <div className="text-sm font-mono font-bold text-cyan-300 tabular-data">
              {latencyV1.toFixed(1)}ms
            </div>
            <div className="text-[9px] font-mono text-cyan-400/80">p50 Latency</div>
          </div>

          {/* v2.0 Latency */}
          <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-center">
            <div className="text-[9px] font-mono uppercase text-emerald-400 mb-0.5">v2.0 Context</div>
            <div className="text-sm font-mono font-bold text-emerald-300 tabular-data">
              {latencyV2.toFixed(1)}ms
            </div>
            <div className="text-[9px] font-mono text-emerald-400/80">Routine Net</div>
          </div>
        </div>

        {/* 3D Visual Map Legend */}
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/[0.02] border border-white/[0.05] text-[10px] font-mono">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-1 rounded-full bg-cyan-400" />
            <span className="text-stone-300">v1.0 Cyan Arcs</span>
          </div>
          <span className="text-stone-600">vs</span>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-1 rounded-full bg-emerald-400" />
            <span className="text-stone-300">v2.0 Emerald Arcs</span>
          </div>
        </div>
      </div>

      {/* Side-by-Side Head-to-Head Ranked Cards */}
      <div className="space-y-2">
        <div className="text-[10px] font-mono uppercase tracking-wider text-stone-400 px-1 flex items-center justify-between">
          <span>Ranked Candidates (v2.0 vs v1.0)</span>
          <span>Rank / Prob Delta</span>
        </div>

        {predsV2.map((p, idx) => {
          const v2Rank = idx + 1;
          const placeId = p.place_id || p.id;
          const v1Info = v1RankMap.get(placeId);

          const isSelected = selectedPlaceId === placeId;
          const isHovered = hoveredPlaceId === placeId;
          const categoryColor = getCategoryColor(p.category);

          // Delta calculations
          let rankDeltaNode = null;
          let probDeltaNode = null;

          if (v1Info) {
            const rankDiff = v1Info.rank - v2Rank; // positive means v2 ranks it higher!
            const probDiff = ((p.prob || 0) - v1Info.prob) * 100;

            if (rankDiff > 0) {
              rankDeltaNode = (
                <span className="text-emerald-400 flex items-center gap-0.5 text-[10px] font-mono font-bold">
                  <TrendingUp className="w-3 h-3" /> ▲ +{rankDiff}
                </span>
              );
            } else if (rankDiff < 0) {
              rankDeltaNode = (
                <span className="text-rose-400 flex items-center gap-0.5 text-[10px] font-mono font-bold">
                  <TrendingDown className="w-3 h-3" /> ▼ {rankDiff}
                </span>
              );
            } else {
              rankDeltaNode = (
                <span className="text-stone-400 flex items-center gap-0.5 text-[10px] font-mono">
                  <Minus className="w-3 h-3" /> =
                </span>
              );
            }

            probDeltaNode = (
              <span
                className={`text-[9px] font-mono tabular-data font-semibold ${
                  probDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {probDiff >= 0 ? `+${probDiff.toFixed(1)}%` : `${probDiff.toFixed(1)}%`}
              </span>
            );
          } else {
            rankDeltaNode = (
              <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[9px] font-mono font-bold border border-cyan-500/30">
                NEW IN v2.0
              </span>
            );
            probDeltaNode = (
              <span className="text-cyan-400 text-[9px] font-mono tabular-data">
                +{(p.prob * 100).toFixed(1)}%
              </span>
            );
          }

          return (
            <motion.div
              key={placeId}
              onClick={() => onSelectPrediction && onSelectPrediction(p)}
              onMouseEnter={() => onHoverPrediction && onHoverPrediction(placeId)}
              onMouseLeave={() => onHoverPrediction && onHoverPrediction(null)}
              className={`p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                isSelected
                  ? 'bg-emerald-500/10 border-emerald-500/50 shadow-md'
                  : isHovered
                  ? 'bg-white/[0.06] border-white/[0.15]'
                  : 'bg-white/[0.02] border-white/[0.06] hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className="w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-mono font-bold text-white shadow-xs"
                    style={{ backgroundColor: categoryColor }}
                  >
                    #{v2Rank}
                  </span>
                  <div>
                    <div className="font-sans font-bold text-xs text-stone-100 leading-tight">
                      {p.name || p.place_name}
                    </div>
                    <div className="text-[10px] font-mono text-stone-400">
                      {p.category} · {(p.distance_km || 0).toFixed(2)} km
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs font-mono font-bold text-emerald-400 tabular-data">
                    {((p.prob || 0) * 100).toFixed(1)}%
                  </div>
                  <div className="text-[9px] font-mono text-stone-400">v2.0 Prob</div>
                </div>
              </div>

              {/* Head-to-Head Comparison Footer */}
              <div className="pt-2 border-t border-white/[0.04] flex items-center justify-between text-[10px] font-mono">
                <div className="flex items-center gap-2">
                  <span className="text-stone-400">
                    v1.0 Rank: {v1Info ? `#${v1Info.rank}` : 'Unranked'}
                  </span>
                  {v1Info && (
                    <span className="text-stone-500">
                      ({(v1Info.prob * 100).toFixed(1)}%)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {rankDeltaNode}
                  {probDeltaNode}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};

export default ModelDuelPanel;
