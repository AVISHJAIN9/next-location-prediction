import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Compass,
  Box,
  RotateCw,
  Plus,
  Minus,
  Maximize2,
  Camera,
  Layers,
  Check,
} from 'lucide-react';
import { STYLE_PRESETS } from './mapStyles';

export const MapCameraHUD = ({
  cameraState = { lng: -74.006, lat: 40.7128, zoom: 12.0, pitch: 45, bearing: 0 },
  cursorCoords = null,
  is3D = true,
  isOrbiting = false,
  onToggle3D,
  onToggleOrbit,
  onResetNorth,
  onZoomIn,
  onZoomOut,
  onFitBounds,
  onCaptureScreenshot,
  selectedPreset = 'dark-3d',
  onSelectPreset,
}) => {
  const [showStyleMenu, setShowStyleMenu] = useState(false);

  // Compass needle rotation opposes the map bearing to always point North
  const compassAngle = -(cameraState.bearing || 0);

  // Active coordinates display: cursor position if available, fallback to camera center
  const displayLng = cursorCoords?.lng !== undefined ? cursorCoords.lng : cameraState.lng;
  const displayLat = cursorCoords?.lat !== undefined ? cursorCoords.lat : cameraState.lat;

  return (
    <>
      {/* Floating Monospace Telemetry Strip (Bottom Center / Bottom Left) */}
      <div className="absolute bottom-4 left-4 z-20 pointer-events-auto">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl glass-hud border border-white/[0.08] dark:border-white/[0.08] shadow-xl text-[10px] font-mono tabular-data text-stone-400 dark:text-stone-400 select-none backdrop-blur-xl">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-semibold text-stone-200 dark:text-stone-200">
              {displayLng < -50 && displayLng > -90 && displayLat > 35 && displayLat < 45
                ? 'NYC-3D'
                : displayLng > 130 && displayLng < 145 && displayLat > 30 && displayLat < 40
                ? 'TKY-3D'
                : 'GEO-3D'}
            </span>
          </div>
          <span className="text-stone-600 dark:text-stone-600">|</span>
          <span>
            LAT <strong className="text-stone-200 dark:text-stone-100">{displayLat?.toFixed(4)}°N</strong>
          </span>
          <span>
            LON <strong className="text-stone-200 dark:text-stone-100">{displayLng?.toFixed(4)}°E</strong>
          </span>
          <span className="text-stone-600 dark:text-stone-600">|</span>
          <span>
            Z <strong className="text-stone-200 dark:text-stone-100">{cameraState.zoom?.toFixed(1)}</strong>
          </span>
          <span>
            PITCH <strong className="text-stone-200 dark:text-stone-100">{Math.round(cameraState.pitch || 0)}°</strong>
          </span>
          <span>
            BEARING <strong className="text-stone-200 dark:text-stone-100">{Math.round(cameraState.bearing || 0)}°</strong>
          </span>
        </div>
      </div>

      {/* Floating 3D Camera Controls HUD (Bottom Right) */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col items-end gap-2 pointer-events-auto">
        {/* Style Presets Dropdown */}
        <AnimatePresence>
          {showStyleMenu && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="glass-hud backdrop-blur-2xl rounded-2xl border border-white/[0.08] dark:border-white/[0.08] p-2 shadow-2xl mb-1 min-w-[170px]"
            >
              <div className="text-[10px] font-mono tracking-wider text-stone-400 dark:text-stone-400 uppercase px-2 py-1 mb-1 border-b border-white/[0.06] dark:border-white/[0.06]">
                Map Vector Styles
              </div>
              <div className="flex flex-col gap-1">
                {STYLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => {
                      if (onSelectPreset) onSelectPreset(preset.id);
                      setShowStyleMenu(false);
                    }}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-mono transition-all text-left ${
                      selectedPreset === preset.id
                        ? 'bg-emerald-500/15 text-emerald-400 font-semibold border border-emerald-500/30'
                        : 'text-stone-300 dark:text-stone-300 hover:bg-white/[0.06] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{preset.label}</span>
                    {selectedPreset === preset.id && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Primary Camera Control Column */}
        <div className="glass-hud backdrop-blur-2xl rounded-2xl border border-white/[0.08] dark:border-white/[0.08] p-1.5 flex flex-col items-center gap-1.5 shadow-2xl">
          {/* Compass Rose Dial */}
          <button
            onClick={onResetNorth}
            title={`Bearing ${Math.round(cameraState.bearing || 0)}° — Click to Reset North`}
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/[0.08] dark:hover:bg-white/[0.08] text-stone-300 dark:text-stone-200 transition-colors relative group"
          >
            <div
              className="relative w-6 h-6 flex items-center justify-center transition-transform duration-100 ease-out"
              style={{ transform: `rotate(${compassAngle}deg)` }}
            >
              <Compass className="w-5 h-5 text-stone-400 group-hover:text-stone-200" />
              <div className="absolute top-0 w-1 h-1.5 rounded-t-sm bg-rose-500" />
            </div>
          </button>

          <div className="w-6 h-[1px] bg-white/[0.08] dark:bg-white/[0.08]" />

          {/* 3D / 2D Isometric Pitch Toggle */}
          <button
            onClick={onToggle3D}
            title={is3D ? 'Switch to 2D Top-Down View (pitch: 0°)' : 'Switch to 3D Isometric View (pitch: 52°)'}
            className={`w-9 h-9 rounded-xl flex flex-col items-center justify-center transition-all text-xs font-mono font-bold ${
              is3D
                ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 shadow-sm'
                : 'text-stone-400 hover:bg-white/[0.08] hover:text-stone-200'
            }`}
          >
            <Box className="w-4 h-4" />
            <span className="text-[9px] leading-none mt-0.5">{is3D ? '3D' : '2D'}</span>
          </button>

          {/* Cinematic 360° Orbit Button */}
          <button
            onClick={onToggleOrbit}
            title={isOrbiting ? 'Pause 360° Cinematic Orbit' : 'Start Cinematic 360° Orbit (Space)'}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all relative ${
              isOrbiting
                ? 'bg-emerald-500/25 text-emerald-400 border border-emerald-500/40'
                : 'text-stone-400 hover:bg-white/[0.08] hover:text-stone-200'
            }`}
          >
            <RotateCw className={`w-4 h-4 ${isOrbiting ? 'animate-spin' : ''}`} style={{ animationDuration: '6s' }} />
            {isOrbiting && (
              <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
            )}
          </button>

          <div className="w-6 h-[1px] bg-white/[0.08] dark:bg-white/[0.08]" />

          {/* Zoom In */}
          <button
            onClick={onZoomIn}
            title="Zoom In"
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/[0.08] text-stone-300 dark:text-stone-200 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>

          {/* Zoom Out */}
          <button
            onClick={onZoomOut}
            title="Zoom Out"
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/[0.08] text-stone-300 dark:text-stone-200 transition-colors"
          >
            <Minus className="w-4 h-4" />
          </button>

          <div className="w-6 h-[1px] bg-white/[0.08] dark:bg-white/[0.08]" />

          {/* Fit Bounds */}
          <button
            onClick={onFitBounds}
            title="Fit to Spatial Bounds"
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/[0.08] text-stone-400 hover:text-stone-200 transition-colors"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          {/* Vector Style Selector Toggle */}
          <button
            onClick={() => setShowStyleMenu((prev) => !prev)}
            title="Select Vector / Raster Map Style"
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
              showStyleMenu
                ? 'bg-white/[0.12] text-stone-100'
                : 'text-stone-400 hover:bg-white/[0.08] hover:text-stone-200'
            }`}
          >
            <Layers className="w-4 h-4" />
          </button>

          {/* Capture PNG Screenshot */}
          {onCaptureScreenshot && (
            <button
              onClick={onCaptureScreenshot}
              title="Capture 3D Map PNG Screenshot"
              className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/[0.08] text-stone-400 hover:text-cyan-400 transition-colors"
            >
              <Camera className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </>
  );
};

export default MapCameraHUD;
