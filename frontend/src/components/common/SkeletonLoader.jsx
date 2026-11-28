import React from 'react';

const SHIMMER_BASE =
  'relative overflow-hidden bg-stone-200/80 dark:bg-obsidian-850/80 before:absolute before:inset-0 before:-translate-x-full before:animate-shimmer before:bg-gradient-to-r before:from-transparent before:via-white/30 dark:before:via-white/[0.07] before:to-transparent';

export const SkeletonLoader = ({ variant = 'card', count = 1, className = '' }) => {
  const items = Array.from({ length: count });

  if (variant === 'map') {
    return (
      <div
        className={`w-full h-80 rounded-2xl border border-black/[0.08] dark:border-white/[0.08] ${SHIMMER_BASE} flex items-center justify-center ${className}`}
      >
        <span className="text-xs font-mono font-medium text-stone-400 dark:text-zinc-600 tracking-wider uppercase">
          Initializing Spatial Canvas & Hexagons...
        </span>
      </div>
    );
  }

  if (variant === 'chart') {
    return (
      <div
        className={`w-full h-64 p-5 rounded-2xl glass-panel border border-black/[0.08] dark:border-white/[0.08] flex flex-col justify-between ${className}`}
      >
        <div className={`h-4 w-1/3 rounded-lg ${SHIMMER_BASE}`} />
        <div className="flex items-end gap-3 h-40 pt-4">
          <div className={`w-1/6 rounded-t-lg h-[40%] ${SHIMMER_BASE}`} />
          <div className={`w-1/6 rounded-t-lg h-[65%] ${SHIMMER_BASE}`} />
          <div className={`w-1/6 rounded-t-lg h-[90%] ${SHIMMER_BASE}`} />
          <div className={`w-1/6 rounded-t-lg h-[50%] ${SHIMMER_BASE}`} />
          <div className={`w-1/6 rounded-t-lg h-[75%] ${SHIMMER_BASE}`} />
          <div className={`w-1/6 rounded-t-lg h-[60%] ${SHIMMER_BASE}`} />
        </div>
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div
        className={`w-full divide-y divide-black/[0.06] dark:divide-white/[0.06] glass-panel rounded-2xl overflow-hidden ${className}`}
      >
        <div className="h-10 px-4 py-2.5 bg-stone-100/50 dark:bg-obsidian-900/50" />
        {items.map((_, i) => (
          <div key={i} className="py-3.5 px-4 flex items-center justify-between gap-4">
            <div className={`h-3.5 w-1/4 rounded ${SHIMMER_BASE}`} />
            <div className={`h-3.5 w-1/3 rounded ${SHIMMER_BASE}`} />
            <div className={`h-3.5 w-1/6 rounded ${SHIMMER_BASE}`} />
          </div>
        ))}
      </div>
    );
  }

  // Default card skeleton with directional light shimmer
  return (
    <div className={`grid gap-3.5 ${className}`}>
      {items.map((_, i) => (
        <div
          key={i}
          className="p-4 rounded-2xl glass-panel border border-black/[0.08] dark:border-white/[0.08] space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className={`h-4 w-1/3 rounded ${SHIMMER_BASE}`} />
            <div className={`h-4 w-1/6 rounded ${SHIMMER_BASE}`} />
          </div>
          <div className={`h-3 w-3/4 rounded ${SHIMMER_BASE}`} />
          <div className={`h-3 w-1/2 rounded ${SHIMMER_BASE}`} />
        </div>
      ))}
    </div>
  );
};

export default SkeletonLoader;
