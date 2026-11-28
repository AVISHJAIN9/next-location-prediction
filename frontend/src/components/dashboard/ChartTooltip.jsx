import React from 'react';

export const ChartTooltip = ({ active, payload, label, unit = '', formatter = null }) => {
  if (!active || !payload || !payload.length) return null;

  return (
    <div className="p-3 rounded-xl glass-hud border border-black/[0.08] dark:border-white/[0.08] shadow-2xl text-xs space-y-1.5 backdrop-blur-2xl">
      {label && (
        <span className="font-display font-bold text-stone-900 dark:text-stone-100 block border-b border-black/[0.06] dark:border-white/[0.06] pb-1">
          {label}
        </span>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const color = entry.color || entry.fill || '#10B981';
          const val = formatter
            ? formatter(entry.value, entry.name)
            : typeof entry.value === 'number'
            ? entry.value.toLocaleString()
            : entry.value;

          return (
            <div key={`tooltip-item-${idx}`} className="flex items-center justify-between gap-4 font-mono text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0 shadow-2xs"
                  style={{ backgroundColor: color }}
                />
                <span className="text-stone-500 dark:text-stone-400 truncate">
                  {entry.name}:
                </span>
              </div>
              <strong className="text-stone-900 dark:text-stone-100 tabular-data font-bold">
                {val} {unit}
              </strong>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ChartTooltip;
