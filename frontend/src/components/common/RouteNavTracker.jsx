import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../../services/api';

/**
 * Dev-only telemetry overlay tracking route change durations and in-flight API requests.
 * Automatically disabled/stripped in production builds.
 */
export const RouteNavTracker = () => {
  if (!import.meta.env.DEV) return null;

  const location = useLocation();
  const lastNavTimeRef = useRef(performance.now());
  const prevPathRef = useRef(location.pathname);

  const [inFlightCount, setInFlightCount] = useState(0);
  const [lastTransitionDuration, setLastTransitionDuration] = useState(null);

  useEffect(() => {
    const unsub = api.subscribeInFlight((count) => {
      setInFlightCount(count);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const now = performance.now();
    const duration = Math.round(now - lastNavTimeRef.current);
    if (prevPathRef.current !== location.pathname) {
      setLastTransitionDuration(duration);
      if (console && console.debug) {
        console.debug(
          `%c[Route Transition]%c ${prevPathRef.current} → ${location.pathname} %c(${duration}ms)%c | in-flight: ${inFlightCount}`,
          'color: #10b981; font-weight: bold',
          'color: #38bdf8',
          duration > 300 ? 'color: #f43f5e; font-weight: bold' : 'color: #10b981',
          'color: #94a3b8'
        );
      }
      prevPathRef.current = location.pathname;
    }
    lastNavTimeRef.current = performance.now();
  }, [location.pathname, inFlightCount]);

  return (
    <div className="fixed bottom-2 right-2 z-50 pointer-events-none opacity-80 hover:opacity-100 transition-opacity select-none hidden lg:block">
      <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-black/85 backdrop-blur-md border border-white/[0.1] text-[10px] font-mono text-zinc-300 shadow-xl">
        <span className="flex items-center gap-1">
          <span className={`w-1.5 h-1.5 rounded-full ${inFlightCount > 0 ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
          <span>Active: {inFlightCount}</span>
        </span>
        {lastTransitionDuration !== null && (
          <>
            <span className="text-zinc-600">|</span>
            <span>
              Route: <strong className={lastTransitionDuration > 300 ? 'text-rose-400' : 'text-emerald-400'}>{lastTransitionDuration}ms</strong>
            </span>
          </>
        )}
      </div>
    </div>
  );
};

export default RouteNavTracker;
