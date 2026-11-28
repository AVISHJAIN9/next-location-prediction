import React from 'react';
import { motion } from 'framer-motion';
import {
  Radar,
  X,
  MapPin,
  CheckCircle2,
  Navigation,
  Compass,
  ArrowRight,
  PlusCircle,
  Layers,
} from 'lucide-react';
import { getCategoryColor } from './mapUtils';

export const NearbyRadarCard = ({
  places = [],
  center = null,
  loading = false,
  onClose,
  onSelectPlace,
  onCheckinHere,
}) => {
  if (!center) return null;

  const [lat, lon] = center;

  return (
    <motion.div
      initial={{ opacity: 0, y: 15, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 15, scale: 0.95 }}
      className="absolute bottom-20 left-4 z-[450] w-80 sm:w-96 rounded-2xl glass-hud border border-cyan-500/30 shadow-2xl p-3.5 space-y-3 bg-stone-950/85 backdrop-blur-2xl select-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
            <Radar className="w-4 h-4 animate-spin-slow" />
          </div>
          <div>
            <div className="font-display font-bold text-xs text-stone-100 flex items-center gap-1.5">
              <span>Spatial Radar Scanner</span>
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
            </div>
            <div className="text-[10px] font-mono text-stone-400">
              Center: {lat.toFixed(4)}°N, {lon.toFixed(4)}°E (k-ring: 2)
            </div>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-white/[0.06] transition-colors"
          title="Close Radar Results"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Discovered Venues List */}
      <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1 no-scrollbar">
        {loading ? (
          <div className="py-8 text-center space-y-2">
            <div className="w-6 h-6 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <div className="text-xs font-mono text-cyan-300">Scanning H3 spatial index...</div>
          </div>
        ) : places.length === 0 ? (
          <div className="py-6 text-center text-xs font-mono text-stone-400">
            No indexed venues discovered within 1.5 km of this coordinate.
          </div>
        ) : (
          places.map((place, idx) => {
            const color = getCategoryColor(place.category);
            const distKm = place.distance_km !== undefined ? place.distance_km : 0;

            return (
              <div
                key={place.id || idx}
                onClick={() => onSelectPlace && onSelectPlace(place)}
                className="p-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.04] hover:border-cyan-500/30 transition-all cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs"
                    style={{ backgroundColor: color }}
                  />
                  <div className="min-w-0">
                    <div className="font-sans font-bold text-xs text-stone-100 truncate">
                      {place.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-stone-400">
                      <span>{place.category}</span>
                      <span>·</span>
                      <span className="text-cyan-400 font-semibold">{distKm.toFixed(2)} km</span>
                      {place.h3_cell && (
                        <>
                          <span>·</span>
                          <span className="text-stone-500 truncate max-w-[80px]">
                            {place.h3_cell}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* 1-Click Check-in Shortcut */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onCheckinHere) onCheckinHere(place);
                  }}
                  className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold flex items-center gap-1 transition-colors shrink-0"
                  title="Check-in at this venue"
                >
                  <PlusCircle className="w-3 h-3 text-emerald-400" />
                  <span>Check-in</span>
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Info Strip */}
      <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[10px] font-mono text-stone-400">
        <span>Found {places.length} nearby venues</span>
        <span className="text-cyan-400 font-semibold">1.5 km Spatial Radius</span>
      </div>
    </motion.div>
  );
};

export default NearbyRadarCard;
