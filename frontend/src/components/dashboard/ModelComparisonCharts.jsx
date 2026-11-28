import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useTheme } from '../../context/ThemeContext';
import ChartTooltip from './ChartTooltip';
import { BarChart3, Info, CheckCircle2, ArrowUpDown, Trophy, TrendingUp } from 'lucide-react';

export const ModelComparisonCharts = ({ models = [] }) => {
  const { isDark } = useTheme();
  const [sortField, setSortField] = useState('acc_at_1');
  const [sortAsc, setSortAsc] = useState(false);

  // Filter strictly to test_set_final delivered benchmark rows
  const validModels = models.filter((m) => !m.source || m.source === 'test_set_final');

  // Prepare chart data (formatted as percentages 0-100%)
  const chartData = validModels.map((m) => ({
    name: m.model_name.replace(' Model', '').replace(' Ranker', ''),
    fullName: m.model_name,
    version: m.model_version,
    'Acc@1': Number((m.acc_at_1 * 100).toFixed(1)),
    'Acc@5': Number((m.acc_at_5 * 100).toFixed(1)),
    'Acc@10': Number((m.acc_at_10 * 100).toFixed(1)),
    MRR: Number((m.mrr * 100).toFixed(1)),
    latency: m.avg_latency_ms,
    isActive: m.is_active,
  }));

  // Baseline model (Most-Frequent / Popularity)
  const baselineModel = validModels.find(
    (m) =>
      m.model_name?.toLowerCase().includes('popular') ||
      m.model_name?.toLowerCase().includes('frequent')
  ) || validModels[0];

  // Highest metrics for highlighting
  const maxAcc1 = Math.max(...validModels.map((m) => m.acc_at_1 || 0));
  const maxAcc5 = Math.max(...validModels.map((m) => m.acc_at_5 || 0));
  const maxAcc10 = Math.max(...validModels.map((m) => m.acc_at_10 || 0));
  const maxMrr = Math.max(...validModels.map((m) => m.mrr || 0));
  const minLatency = Math.min(...validModels.map((m) => m.avg_latency_ms || 999));

  // Sortable table
  const sortedModels = [...validModels].sort((a, b) => {
    const valA = a[sortField];
    const valB = b[sortField];
    if (typeof valA === 'number' && typeof valB === 'number') {
      return sortAsc ? valA - valB : valB - valA;
    }
    return sortAsc ? String(valA).localeCompare(String(valB)) : String(valB).localeCompare(String(valA));
  });

  const handleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const axisColor = isDark ? '#71717a' : '#a1a1aa';
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)';

  return (
    <div className="space-y-6">
      {/* Recharts Grouped Bar Chart */}
      <div className="p-5 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-500" />
              Offline Benchmark Comparison (Top-K Ranking Accuracy & MRR)
            </h3>
            <p className="text-xs font-sans text-stone-500 dark:text-stone-400 mt-0.5">
              Evaluated on chronological 80/10/10 test split across NYC and Tokyo check-ins (source: test_set_final).
            </p>
          </div>

          <span className="text-[10px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 self-start sm:self-auto">
            Scale: 0% – 100%
          </span>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 25 }}>
              <defs>
                <linearGradient id="barAcc1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#059669" stopOpacity={0.8} />
                </linearGradient>
                <linearGradient id="barAcc5" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#0891B2" stopOpacity={0.8} />
                </linearGradient>
                <linearGradient id="barAcc10" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F59E0B" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#D97706" stopOpacity={0.8} />
                </linearGradient>
                <linearGradient id="barMrr" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3F3F46" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#27272A" stopOpacity={0.8} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="name"
                stroke={axisColor}
                fontSize={11}
                tickLine={false}
                axisLine={false}
                interval={0}
                angle={-12}
                textAnchor="end"
              />
              <YAxis
                stroke={axisColor}
                fontSize={11}
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                content={
                  <ChartTooltip
                    unit="%"
                    formatter={(val) => `${val}%`}
                  />
                }
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px', fontFamily: 'JetBrains Mono' }} />
              <Bar dataKey="Acc@1" fill="url(#barAcc1)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Acc@5" fill="url(#barAcc5)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Acc@10" fill="url(#barAcc10)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="MRR" fill="url(#barMrr)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Latency vs Accuracy Benchmark Leaderboard Table */}
      <div className="p-5 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-display font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              Architecture Performance Scorecard
            </h3>
            <p className="text-xs text-stone-400 mt-0.5">
              Hover rows to inspect relative lift over baseline. Highest scores in each metric highlighted.
            </p>
          </div>
          <span className="text-xs text-stone-400 font-mono">
            {models.length} Model Candidates
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            <thead>
              <tr className="text-stone-400 dark:text-zinc-500 font-mono uppercase text-[10px] tracking-wider">
                <th className="py-2.5 px-3">Model Architecture</th>
                <th className="py-2.5 px-3">Version</th>
                <th
                  onClick={() => handleSort('acc_at_1')}
                  className="py-2.5 px-3 cursor-pointer hover:text-emerald-500"
                >
                  <div className="flex items-center gap-1">
                    <span>Acc@1</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('acc_at_5')}
                  className="py-2.5 px-3 cursor-pointer hover:text-emerald-500"
                >
                  <div className="flex items-center gap-1">
                    <span>Acc@5</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('acc_at_10')}
                  className="py-2.5 px-3 cursor-pointer hover:text-emerald-500"
                >
                  <div className="flex items-center gap-1">
                    <span>Acc@10</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('mrr')}
                  className="py-2.5 px-3 cursor-pointer hover:text-emerald-500"
                >
                  <div className="flex items-center gap-1">
                    <span>MRR</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('avg_latency_ms')}
                  className="py-2.5 px-3 cursor-pointer hover:text-emerald-500"
                >
                  <div className="flex items-center gap-1">
                    <span>Latency</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.04] dark:divide-white/[0.04] font-mono">
              {sortedModels.map((m) => {
                const acc1 = (m.acc_at_1 * 100).toFixed(1);
                const acc5 = (m.acc_at_5 * 100).toFixed(1);
                const acc10 = (m.acc_at_10 * 100).toFixed(1);
                const mrr = (m.mrr * 100).toFixed(1);
                const lat = m.avg_latency_ms.toFixed(1);

                // Relative lift over baseline
                const baselineAcc1 = baselineModel?.acc_at_1 || 0.1;
                const liftPct = (((m.acc_at_1 - baselineAcc1) / baselineAcc1) * 100).toFixed(0);

                return (
                  <tr
                    key={m.model_name}
                    className="hover:bg-stone-100/60 dark:hover:bg-stone-800/40 transition-colors group"
                  >
                    <td className="py-3 px-3">
                      <div className="font-sans font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                        <span>{m.model_name}</span>
                        {Number(liftPct) > 0 && (
                          <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                            +{liftPct}% lift
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-stone-500 dark:text-zinc-400">{m.model_version}</td>
                    <td className="py-3 px-3">
                      <span
                        className={
                          m.acc_at_1 === maxAcc1
                            ? 'px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30'
                            : 'text-stone-800 dark:text-stone-200'
                        }
                      >
                        {acc1}%
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={
                          m.acc_at_5 === maxAcc5
                            ? 'px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30'
                            : 'text-stone-800 dark:text-stone-200'
                        }
                      >
                        {acc5}%
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={
                          m.acc_at_10 === maxAcc10
                            ? 'px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30'
                            : 'text-stone-800 dark:text-stone-200'
                        }
                      >
                        {acc10}%
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={
                          m.mrr === maxMrr
                            ? 'px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30'
                            : 'text-stone-800 dark:text-stone-200'
                        }
                      >
                        {mrr}%
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={
                          m.avg_latency_ms === minLatency
                            ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                            : 'text-stone-600 dark:text-zinc-400'
                        }
                      >
                        {lat} ms
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      {m.is_active ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                          <CheckCircle2 className="w-3 h-3" />
                          ACTIVE
                        </span>
                      ) : (
                        <span className="text-[10px] text-stone-400">Offline</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Offline Training Performance Plot Image */}
      <div className="p-5 rounded-2xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-emerald-500" />
              Trained Model Package Evaluation Curve
            </h3>
            <p className="text-xs font-sans text-stone-500 dark:text-stone-400 mt-0.5">
              Source artifact: <code className="font-mono text-emerald-600 dark:text-emerald-400">results_plot.png</code> (Delivered ML Package Benchmark).
            </p>
          </div>
          <span className="text-[10px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 self-start sm:self-auto">
            Test Split (24,444 Rows)
          </span>
        </div>

        <div className="relative rounded-xl overflow-hidden border border-black/[0.06] dark:border-white/[0.08] bg-black/40 flex justify-center items-center p-2">
          <img
            src="/results_plot.png"
            alt="Trained Model Package Performance Comparison"
            className="max-h-96 w-auto object-contain rounded-lg shadow-md"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default ModelComparisonCharts;
