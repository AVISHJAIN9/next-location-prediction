import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GitFork, ArrowRight, Layers, Sparkles, Filter } from 'lucide-react';
import { getCategoryColor } from '../map/mapUtils';

export const TransitionFlowGraph = ({ topPlaceFlows = [], topCategoryFlows = [] }) => {
  const [viewMode, setViewMode] = useState('place'); // 'place' | 'category'
  const [hoveredFlow, setHoveredFlow] = useState(null);
  const [hoveredNode, setHoveredNode] = useState(null); // { type: 'origin' | 'dest', id: string }

  const flows = viewMode === 'place' ? topPlaceFlows : topCategoryFlows;

  // Extract unique origins and destinations
  const { origins, destinations, maxCount } = useMemo(() => {
    const originMap = new Map();
    const destMap = new Map();
    let max = 1;

    flows.forEach((f) => {
      originMap.set(f.from, (originMap.get(f.from) || 0) + f.count);
      destMap.set(f.to, (destMap.get(f.to) || 0) + f.count);
      if (f.count > max) max = f.count;
    });

    const origList = Array.from(originMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);

    const destList = Array.from(destMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);

    return {
      origins: origList,
      destinations: destList,
      maxCount: max,
    };
  }, [flows]);

  // Layout coordinates for SVG
  const svgWidth = 760;
  const svgHeight = 360;
  const originX = 170;
  const destX = 590;

  const originPositions = useMemo(() => {
    const map = new Map();
    const count = Math.max(1, origins.length);
    const gap = (svgHeight - 60) / Math.max(1, count - 1);
    origins.forEach((o, i) => {
      const y = origins.length === 1 ? svgHeight / 2 : 30 + i * gap;
      map.set(o.name, y);
    });
    return map;
  }, [origins, svgHeight]);

  const destPositions = useMemo(() => {
    const map = new Map();
    const count = Math.max(1, destinations.length);
    const gap = (svgHeight - 60) / Math.max(1, count - 1);
    destinations.forEach((d, i) => {
      const y = destinations.length === 1 ? svgHeight / 2 : 30 + i * gap;
      map.set(d.name, y);
    });
    return map;
  }, [destinations, svgHeight]);

  // Ribbon opacity calculation
  const getRibbonOpacity = (flow) => {
    if (hoveredFlow) {
      return hoveredFlow.from === flow.from && hoveredFlow.to === flow.to ? 0.95 : 0.12;
    }
    if (hoveredNode) {
      if (hoveredNode.type === 'origin' && hoveredNode.name === flow.from) return 0.95;
      if (hoveredNode.type === 'dest' && hoveredNode.name === flow.to) return 0.95;
      return 0.12;
    }
    return 0.55;
  };

  const getRibbonWidth = (flow) => {
    return Math.max(2, Math.min(16, (flow.count / maxCount) * 14));
  };

  return (
    <div className="p-4 rounded-2xl glass-hud border border-white/[0.08] dark:border-white/[0.08] shadow-2xl space-y-4 select-none">
      {/* Header Strip & View Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <GitFork className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-display font-bold text-sm text-stone-100 flex items-center gap-2">
              <span>Origin → Destination Transition Ribbons</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/25">
                P(B | A) Flow
              </span>
            </h3>
            <p className="text-[10px] font-mono text-stone-400">
              Consecutive movement transitions within 24 hours. Ribbon thickness reflects trip volume.
            </p>
          </div>
        </div>

        {/* Mode Toggle: By Place vs By Category */}
        <div className="flex items-center p-0.5 rounded-xl bg-stone-900/80 border border-white/[0.08] text-xs font-mono">
          <button
            onClick={() => setViewMode('place')}
            className={`px-3 py-1 rounded-lg transition-all font-bold ${
              viewMode === 'place'
                ? 'bg-cyan-500 text-stone-950 shadow-sm'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            By Venue
          </button>
          <button
            onClick={() => setViewMode('category')}
            className={`px-3 py-1 rounded-lg transition-all font-bold ${
              viewMode === 'category'
                ? 'bg-emerald-500 text-stone-950 shadow-sm'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            By Category
          </button>
        </div>
      </div>

      {/* SVG Canvas Container */}
      <div className="relative w-full overflow-x-auto pb-2 no-scrollbar">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto min-w-[650px] overflow-visible"
        >
          <defs>
            {/* Linear gradients for ribbons */}
            {flows.map((flow, i) => {
              const color = getCategoryColor(flow.to);
              return (
                <linearGradient
                  key={`grad-${i}`}
                  id={`flowGrad-${i}`}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="0%"
                >
                  <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.8" />
                  <stop offset="100%" stopColor={color} stopOpacity="0.9" />
                </linearGradient>
              );
            })}
          </defs>

          {/* Smooth Cubic Bezier Transition Ribbons */}
          {flows.map((flow, i) => {
            const y1 = originPositions.get(flow.from);
            const y2 = destPositions.get(flow.to);
            if (y1 === undefined || y2 === undefined) return null;

            const isHovered =
              hoveredFlow?.from === flow.from && hoveredFlow?.to === flow.to;
            const opacity = getRibbonOpacity(flow);
            const strokeWidth = getRibbonWidth(flow);
            const dx = destX - originX;

            const d = `M ${originX} ${y1} C ${originX + dx * 0.45} ${y1}, ${
              destX - dx * 0.45
            } ${y2}, ${destX} ${y2}`;

            return (
              <g key={`flow-${flow.from}-${flow.to}-${i}`}>
                {/* Wider invisible hit area for easy pointer targeting */}
                <path
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={Math.max(16, strokeWidth + 8)}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredFlow(flow)}
                  onMouseLeave={() => setHoveredFlow(null)}
                />

                {/* Visible colored cubic ribbon */}
                <path
                  d={d}
                  fill="none"
                  stroke={`url(#flowGrad-${i})`}
                  strokeWidth={strokeWidth}
                  strokeOpacity={opacity}
                  strokeLinecap="round"
                  strokeDasharray={isHovered ? '6 4' : 'none'}
                  className="transition-all duration-200 pointer-events-none"
                />
              </g>
            );
          })}

          {/* Left Column: Origin Nodes */}
          {origins.map((orig) => {
            const y = originPositions.get(orig.name);
            if (y === undefined) return null;
            const isHovered = hoveredNode?.type === 'origin' && hoveredNode?.name === orig.name;

            return (
              <g
                key={`orig-${orig.name}`}
                transform={`translate(0, ${y})`}
                onMouseEnter={() => setHoveredNode({ type: 'origin', name: orig.name })}
                onMouseLeave={() => setHoveredNode(null)}
                className="cursor-pointer group"
              >
                {/* Node Pill */}
                <rect
                  x="0"
                  y="-14"
                  width={originX - 10}
                  height="28"
                  rx="6"
                  fill={isHovered ? 'rgba(6, 182, 212, 0.2)' : 'rgba(255, 255, 255, 0.04)'}
                  stroke={isHovered ? '#06B6D4' : 'rgba(255, 255, 255, 0.08)'}
                  strokeWidth="1"
                  className="transition-colors"
                />
                <circle cx={originX - 10} cy="0" r="4" fill="#06B6D4" />

                {/* Text Label */}
                <text
                  x="12"
                  y="1"
                  dominantBaseline="middle"
                  className="fill-stone-200 text-[11px] font-sans font-bold select-none group-hover:fill-cyan-300"
                >
                  {orig.name.length > 18 ? `${orig.name.slice(0, 16)}…` : orig.name}
                </text>
                <text
                  x={originX - 22}
                  y="1"
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="fill-cyan-400 text-[10px] font-mono font-semibold"
                >
                  {orig.count}x
                </text>
              </g>
            );
          })}

          {/* Right Column: Destination Nodes */}
          {destinations.map((dest) => {
            const y = destPositions.get(dest.name);
            if (y === undefined) return null;
            const isHovered = hoveredNode?.type === 'dest' && hoveredNode?.name === dest.name;
            const catColor = getCategoryColor(dest.name);

            return (
              <g
                key={`dest-${dest.name}`}
                transform={`translate(${destX + 10}, ${y})`}
                onMouseEnter={() => setHoveredNode({ type: 'dest', name: dest.name })}
                onMouseLeave={() => setHoveredNode(null)}
                className="cursor-pointer group"
              >
                {/* Node Pill */}
                <rect
                  x="0"
                  y="-14"
                  width={svgWidth - destX - 15}
                  height="28"
                  rx="6"
                  fill={isHovered ? `${catColor}33` : 'rgba(255, 255, 255, 0.04)'}
                  stroke={isHovered ? catColor : 'rgba(255, 255, 255, 0.08)'}
                  strokeWidth="1"
                  className="transition-colors"
                />
                <circle cx="0" cy="0" r="4" fill={catColor} />

                {/* Text Label */}
                <text
                  x="12"
                  y="1"
                  dominantBaseline="middle"
                  className="fill-stone-200 text-[11px] font-sans font-bold select-none group-hover:fill-white"
                >
                  {dest.name.length > 18 ? `${dest.name.slice(0, 16)}…` : dest.name}
                </text>
                <text
                  x={svgWidth - destX - 25}
                  y="1"
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="fill-stone-400 text-[10px] font-mono font-semibold"
                >
                  {dest.count}x
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Floating Transition Details Tooltip / Card */}
      <AnimatePresence>
        {hoveredFlow && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="p-3 rounded-xl bg-white/[0.04] dark:bg-white/[0.05] border border-cyan-500/30 flex flex-wrap items-center justify-between gap-3 text-xs font-mono shadow-xl backdrop-blur-xl"
          >
            <div className="flex items-center gap-2">
              <span className="font-bold text-cyan-400">{hoveredFlow.from}</span>
              <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
              <span
                className="font-bold"
                style={{ color: getCategoryColor(hoveredFlow.to) }}
              >
                {hoveredFlow.to}
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div>
                Transition Trips: <strong className="text-stone-100">{hoveredFlow.count}</strong>
              </div>
              <div>
                Conditional Probability:{' '}
                <strong className="text-emerald-400 tabular-data font-bold">
                  P({hoveredFlow.to} | {hoveredFlow.from}) = {hoveredFlow.probability}%
                </strong>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default TransitionFlowGraph;
