import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import {
  Dna,
  Compass,
  MapPin,
  TrendingUp,
  Clock,
  Sparkles,
  PieChart,
  Layers,
  Activity,
} from 'lucide-react';
import AnimatedNumber from '../common/AnimatedNumber';
import ChartTooltip from '../dashboard/ChartTooltip';
import { getCategoryColor } from '../map/mapUtils';

export const MobilityDnaProfile = ({ analytics }) => {
  const {
    predictabilityScore = 0,
    shannonEntropy = 0,
    radiusOfGyrationKm = 0,
    explorationRatioPct = 0,
    avgTripDistanceKm = 0,
    uniquePlacesCount = 0,
    peakMobilityWindow = 'N/A',
    archetypeSummary = 'Balanced Urban Mover',
    hourlyActivityData = [],
    categoryBreakdown = [],
  } = analytics || {};

  // Circular gauge circumference for r=40
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (predictabilityScore / 100) * circumference;

  const getPredictabilityColor = (score) => {
    if (score >= 70) return '#10B981'; // Emerald
    if (score >= 40) return '#06B6D4'; // Cyan
    return '#F59E0B'; // Amber
  };

  const ringColor = getPredictabilityColor(predictabilityScore);

  return (
    <div className="space-y-4 select-none">
      {/* Top Banner: Archetype & Predictability Ring */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Predictability Index Ring (md:col-span-4) */}
        <div className="md:col-span-4 p-4 rounded-2xl glass-hud border border-white/[0.08] dark:border-white/[0.08] shadow-2xl flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-mono text-stone-400">
              <Dna className="w-3.5 h-3.5 text-emerald-400" />
              <span>Predictability Index</span>
            </div>
            <div className="font-display font-bold text-xl text-stone-100 leading-tight">
              {predictabilityScore >= 70
                ? 'High Determinism'
                : predictabilityScore >= 40
                ? 'Semi-Structured'
                : 'Highly Exploratory'}
            </div>
            <div className="text-[10px] font-mono text-stone-400">
              Entropy H = <strong className="text-stone-200">{shannonEntropy}</strong> bits (
              {uniquePlacesCount} venues)
            </div>
          </div>

          {/* Radial SVG Progress Gauge */}
          <div className="relative w-24 h-24 flex items-center justify-center shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
              {/* Background Track */}
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="rgba(255, 255, 255, 0.08)"
                strokeWidth="8"
              />
              {/* Active Progress Bar */}
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={ringColor}
                strokeWidth="8"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                className="transition-all duration-1000 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono font-bold text-lg text-stone-100 leading-none tabular-data">
                <AnimatedNumber value={predictabilityScore} suffix="%" />
              </span>
              <span className="text-[9px] font-mono text-stone-400 uppercase mt-0.5">Score</span>
            </div>
          </div>
        </div>

        {/* Spatial Footprint Metrics Strip (md:col-span-8) */}
        <div className="md:col-span-8 p-4 rounded-2xl glass-hud border border-white/[0.08] dark:border-white/[0.08] shadow-2xl flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-cyan-400" />
              <span className="font-display font-bold text-sm text-stone-100">
                Spatial Footprint & Movement Archetype
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-cyan-500/15 text-cyan-300 font-mono text-xs font-bold border border-cyan-500/30">
              {archetypeSummary}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-white/[0.04]">
            {/* Radius of Gyration */}
            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04]">
              <div className="text-[10px] font-mono text-stone-400 uppercase">Gyration Radius</div>
              <div className="text-base font-mono font-bold text-stone-100 tabular-data mt-0.5">
                <AnimatedNumber value={radiusOfGyrationKm} decimals={2} suffix=" km" />
              </div>
              <div className="text-[9px] font-mono text-stone-400">Spatial Spread</div>
            </div>

            {/* Average Hop Distance */}
            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04]">
              <div className="text-[10px] font-mono text-stone-400 uppercase">Avg Trip Hop</div>
              <div className="text-base font-mono font-bold text-stone-100 tabular-data mt-0.5">
                <AnimatedNumber value={avgTripDistanceKm} decimals={2} suffix=" km" />
              </div>
              <div className="text-[9px] font-mono text-stone-400">Hop Distance</div>
            </div>

            {/* Exploration Ratio */}
            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04]">
              <div className="text-[10px] font-mono text-stone-400 uppercase">Exploration Ratio</div>
              <div className="text-base font-mono font-bold text-amber-400 tabular-data mt-0.5">
                <AnimatedNumber value={explorationRatioPct} suffix="%" />
              </div>
              <div className="text-[9px] font-mono text-stone-400">Non-Top-3 Visits</div>
            </div>

            {/* Peak Mobility Window */}
            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04]">
              <div className="text-[10px] font-mono text-stone-400 uppercase">Peak Mobility</div>
              <div className="text-xs font-mono font-bold text-emerald-400 truncate mt-1">
                {peakMobilityWindow.split('·')[0]}
              </div>
              <div className="text-[9px] font-mono text-stone-400 truncate">
                {peakMobilityWindow.split('·')[1] || 'Daily Window'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hourly Movement Curve: Weekday vs Weekend AreaChart */}
      <div className="p-4 rounded-2xl glass-hud border border-white/[0.08] dark:border-white/[0.08] shadow-2xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <span className="font-display font-bold text-sm text-stone-100">
              Diurnal Hourly Activity Curve
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-1 rounded-full bg-emerald-500" />
              <span className="text-stone-300">Weekday Routine</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-1 rounded-full bg-cyan-500" />
              <span className="text-stone-300">Weekend Mover</span>
            </div>
          </div>
        </div>

        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={hourlyActivityData}
              margin={{ top: 8, right: 12, left: -20, bottom: 0 }}
            >
              <defs>
                <linearGradient id="gradWeekday" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="gradWeekend" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="hour"
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: 'monospace' }}
                interval={2}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: 'monospace' }}
              />
              <Tooltip
                content={
                  <ChartTooltip
                    valueFormatter={(v) => `${v} check-ins`}
                    labelFormatter={(label) => `Hour Slot: ${label}`}
                  />
                }
              />
              <Area
                type="monotone"
                dataKey="weekday"
                name="Weekday Activity"
                stroke="#10B981"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#gradWeekday)"
              />
              <Area
                type="monotone"
                dataKey="weekend"
                name="Weekend Activity"
                stroke="#06B6D4"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#gradWeekend)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Affinity Breakdown Strip */}
      {categoryBreakdown.length > 0 && (
        <div className="p-4 rounded-2xl glass-hud border border-white/[0.08] dark:border-white/[0.08] shadow-2xl space-y-3">
          <div className="flex items-center gap-2">
            <PieChart className="w-4 h-4 text-amber-400" />
            <span className="font-display font-bold text-sm text-stone-100">
              Categorical Venue Affinity Mix
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
            {categoryBreakdown.slice(0, 6).map((cat) => {
              const color = getCategoryColor(cat.category);
              return (
                <div
                  key={cat.category}
                  className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04] space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-sans font-bold text-stone-200">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      <span className="truncate">{cat.category}</span>
                    </div>
                    <span className="font-mono text-stone-400 tabular-data">{cat.pct}%</span>
                  </div>
                  <div className="w-full h-1 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${cat.pct}%`, backgroundColor: color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default MobilityDnaProfile;
