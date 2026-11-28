import React, { useMemo, useState, useRef, useEffect } from 'react';
import SpatialMap3D from '../map3d/SpatialMap3D';
import {
  createH3ExtrusionLayer,
  createPredictionArcLayer,
  createOriginBeaconLayer,
  createRankedTargetLayer,
} from '../map3d/deckLayers';
import { Crosshair, RotateCcw, Sparkles, Navigation, Layers, Info } from 'lucide-react';
import { getCategoryColor } from '../map/mapUtils';

export const PredictionMap = ({
  predictions = [],
  heatmapCells = [],
  currentCoords = [40.7128, -74.006],
  selectedPlaceId = null,
  hoveredPlaceId = null,
  onSelectPrediction = null,
  showConnectors = true,
  showHeatmap = true,
  // Teleport counterfactual props
  teleportActive = false,
  isTeleported = false,
  onTeleport = null,
  onResetTeleport = null,
  // Model Duel props
  isDuelMode = false,
  duelPredictionsV1 = [],
  duelPredictionsV2 = [],
}) => {
  const map3dRef = useRef(null);
  const [hoverInfo, setHoverInfo] = useState(null);

  // Normalize current anchor coordinates
  const anchorLat = currentCoords?.[0] ?? 40.7128;
  const anchorLon = currentCoords?.[1] ?? -74.006;
  const originObj = useMemo(
    () => ({ lat: anchorLat, lon: anchorLon }),
    [anchorLat, anchorLon]
  );

  // Auto-focus camera on origin when city/user origin anchor changes
  useEffect(() => {
    if (!map3dRef.current || !currentCoords) return;
    map3dRef.current.flyTo({
      lon: anchorLon,
      lat: anchorLat,
      zoom: 12.6,
      pitch: 52,
      duration: 900,
    });
  }, [anchorLat, anchorLon, currentCoords]);

  // Auto-focus camera on target when selectedPlaceId changes
  useEffect(() => {
    if (!selectedPlaceId || !map3dRef.current) return;
    const target = (isDuelMode ? duelPredictionsV2 : predictions).find(
      (p) => (p.place_id || p.id) === selectedPlaceId
    );
    if (target && (target.place_lat || target.lat) && (target.place_lon || target.lon)) {
      const lat = target.place_lat || target.lat;
      const lon = target.place_lon || target.lon;
      map3dRef.current.flyTo({
        lon,
        lat,
        zoom: 14.5,
        pitch: 55,
        duration: 1200,
      });
    }
  }, [selectedPlaceId, isDuelMode, duelPredictionsV2, predictions]);

  // Handle map clicks (e.g. Counterfactual Teleport)
  const handleMapClick = (e) => {
    if (teleportActive && onTeleport && e?.lng !== undefined && e?.lat !== undefined) {
      onTeleport([e.lat, e.lng]);
    }
  };

  // Build GPU Deck.gl layers
  const layers = useMemo(() => {
    const layerList = [];

    // 1. 3D Extruded H3 Confidence Towers
    if (showHeatmap && heatmapCells && heatmapCells.length > 0) {
      const h3Layer = createH3ExtrusionLayer(heatmapCells, {
        layerId: 'h3-extrusions',
        onHover: (info) => setHoverInfo(info),
        onClick: (info) => {
          if (info.object && onSelectPrediction) {
            // Find closest candidate if applicable
          }
        },
      });
      if (h3Layer) layerList.push(h3Layer);
    }

    // 2. 3D Prediction Flight Arcs
    if (showConnectors) {
      if (isDuelMode) {
        // Dual model arcs: v1.0 (Cyan) vs v2.0 (Emerald)
        const v1Arcs = createPredictionArcLayer(originObj, duelPredictionsV1, {
          layerId: 'duel-arcs-v1',
          sourceColor: [6, 182, 212, 230], // Cyan
          targetColor: [6, 182, 212, 240], // Cyan target
          heightFactor: 0.38,
          selectedPlaceId,
          hoveredPlaceId,
          onHover: (info) => setHoverInfo(info),
          onClick: (info) => {
            if (info.object && onSelectPrediction) onSelectPrediction(info.object);
          },
        });
        if (v1Arcs) layerList.push(v1Arcs);

        const v2Arcs = createPredictionArcLayer(originObj, duelPredictionsV2, {
          layerId: 'duel-arcs-v2',
          sourceColor: [16, 185, 129, 230], // Emerald
          targetColor: [16, 185, 129, 255], // Emerald target
          heightFactor: 0.52, // Higher arc for contrast
          selectedPlaceId,
          hoveredPlaceId,
          onHover: (info) => setHoverInfo(info),
          onClick: (info) => {
            if (info.object && onSelectPrediction) onSelectPrediction(info.object);
          },
        });
        if (v2Arcs) layerList.push(v2Arcs);
      } else {
        // Single model flight arcs
        const arcs = createPredictionArcLayer(originObj, predictions, {
          layerId: 'prediction-arcs',
          selectedPlaceId,
          hoveredPlaceId,
          onHover: (info) => setHoverInfo(info),
          onClick: (info) => {
            if (info.object && onSelectPrediction) onSelectPrediction(info.object);
          },
        });
        if (arcs) layerList.push(arcs);
      }
    }

    // 3. Origin Anchor Beacon (Cyan Real GPS vs Pulsing Amber Simulated Origin)
    const originLayers = createOriginBeaconLayer(originObj, { isSimulated: isTeleported });
    layerList.push(...originLayers);

    // 4. Ranked Destination Target Beacons (#1, #2, #3 badges)
    const activePredictions = isDuelMode ? duelPredictionsV2 : predictions;
    if (activePredictions && activePredictions.length > 0) {
      const targetLayers = createRankedTargetLayer(activePredictions, {
        selectedPlaceId,
        hoveredPlaceId,
        onHover: (info) => setHoverInfo(info),
        onClick: (info) => {
          if (info.object && onSelectPrediction) onSelectPrediction(info.object);
        },
      });
      layerList.push(...targetLayers);
    }

    return layerList;
  }, [
    showHeatmap,
    heatmapCells,
    showConnectors,
    originObj,
    predictions,
    selectedPlaceId,
    hoveredPlaceId,
    isTeleported,
    isDuelMode,
    duelPredictionsV1,
    duelPredictionsV2,
    onSelectPrediction,
  ]);

  return (
    <div
      className={`relative w-full h-full select-none ${
        teleportActive ? 'cursor-crosshair' : 'cursor-grab'
      }`}
    >
      {/* 3D WebGL Map Engine with Deck.gl Overlay */}
      <SpatialMap3D
        ref={map3dRef}
        layers={layers}
        initialCenter={[anchorLon, anchorLat]}
        initialZoom={13.2}
        initialPitch={52}
        initialBearing={-18}
        onMapClick={handleMapClick}
      >
        {/* Teleport Targeting Reticle Banner */}
        {teleportActive && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
            <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-300 backdrop-blur-2xl shadow-2xl text-xs font-mono animate-pulse">
              <Crosshair className="w-4 h-4 text-amber-400" />
              <span className="font-bold">
                Click anywhere on the map to simulate predicting from that location
              </span>
            </div>
          </div>
        )}

        {/* Simulated Teleport Active Reset Badge */}
        {isTeleported && !teleportActive && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-2xl glass-hud border border-amber-500/30 text-xs font-mono backdrop-blur-2xl shadow-xl">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
              <span className="text-stone-300 font-semibold">Simulated Origin Active:</span>
              <span className="text-amber-400 font-bold tabular-data">
                {anchorLat.toFixed(4)}°N, {anchorLon.toFixed(4)}°E
              </span>
              <button
                onClick={onResetTeleport}
                className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition-colors ml-1 font-bold"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>
          </div>
        )}

        {/* Model Duel Legend Indicator (Top Left under control bar) */}
        {isDuelMode && (
          <div className="absolute top-16 left-4 z-20 pointer-events-auto">
            <div className="flex items-center gap-3 px-3 py-1.5 rounded-xl glass-hud border border-white/[0.08] dark:border-white/[0.08] text-[10px] font-mono backdrop-blur-xl shadow-lg">
              <span className="font-bold text-stone-200">DUEL ARCS:</span>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-cyan-400" />
                <span className="text-cyan-300 font-semibold">v1.0 (Markov)</span>
              </div>
              <span className="text-stone-600">|</span>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="text-emerald-300 font-semibold">v2.0 (Context)</span>
              </div>
            </div>
          </div>
        )}

        {/* 60fps GPU Hover Pick Tooltip */}
        {hoverInfo?.object && hoverInfo.x && hoverInfo.y && (
          <div
            className="absolute z-40 pointer-events-none transition-transform duration-75 ease-out"
            style={{
              left: hoverInfo.x,
              top: hoverInfo.y,
              transform: 'translate(-50%, -120%)',
            }}
          >
            <div className="glass-hud backdrop-blur-2xl rounded-xl border border-white/[0.12] dark:border-white/[0.12] p-2.5 shadow-2xl text-xs font-mono min-w-[190px] max-w-[280px]">
              {hoverInfo.object.h3_cell ? (
                // H3 Confidence Tower Tooltip
                <div>
                  <div className="flex items-center gap-1.5 text-emerald-400 font-bold mb-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>H3 Spatial Confidence Tower</span>
                  </div>
                  <div className="text-[10px] text-stone-400 mb-1 truncate">
                    Hex: <strong className="text-stone-200">{hoverInfo.object.h3_cell}</strong>
                  </div>
                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-white/[0.06]">
                    <span className="text-stone-400">Confidence:</span>
                    <strong className="text-emerald-400 tabular-data font-bold">
                      {((hoverInfo.object.weight || 0) * 100).toFixed(1)}%
                    </strong>
                  </div>
                  <div className="flex items-center justify-between text-[10px] pt-0.5">
                    <span className="text-stone-400">Elevation Rank:</span>
                    <strong className="text-cyan-400">
                      #{hoverInfo.object.elevationRank || 1}
                    </strong>
                  </div>
                </div>
              ) : hoverInfo.object.place_name || hoverInfo.object.name ? (
                // Venue Target Beacon Tooltip
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="font-sans font-bold text-xs text-stone-100 truncate">
                      {hoverInfo.object.place_name || hoverInfo.object.name}
                    </div>
                    {hoverInfo.object.rank && (
                      <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-400 font-bold text-[10px]">
                        #{hoverInfo.object.rank}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-stone-400 mb-1.5">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{
                        backgroundColor: getCategoryColor(hoverInfo.object.category),
                      }}
                    />
                    <span>{hoverInfo.object.category || 'Venue'}</span>
                    {hoverInfo.object.distance_km !== undefined && (
                      <span>· {hoverInfo.object.distance_km.toFixed(2)} km</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-white/[0.06]">
                    <span className="text-stone-400">Predicted Prob:</span>
                    <strong className="text-emerald-400 tabular-data font-bold">
                      {((hoverInfo.object.prob || 0) * 100).toFixed(1)}%
                    </strong>
                  </div>
                </div>
              ) : hoverInfo.object.isSimulated !== undefined ? (
                // Origin Anchor Tooltip
                <div>
                  <div className="flex items-center gap-1.5 font-bold mb-1 text-cyan-400">
                    <Navigation className="w-3.5 h-3.5" />
                    <span>{hoverInfo.object.label}</span>
                  </div>
                  <div className="text-[10px] text-stone-400">
                    {hoverInfo.object.isSimulated
                      ? 'Simulated Counterfactual Anchor'
                      : 'Last Known User Location'}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </SpatialMap3D>
    </div>
  );
};

export default PredictionMap;
