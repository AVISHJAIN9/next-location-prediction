import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import PlaceSearchInput from './PlaceSearchInput';
import {
  MapPin,
  X,
  PlusCircle,
  CloudRain,
  Thermometer,
  Calendar,
  AlertTriangle,
  ChevronRight,
  Sparkles,
  Compass,
  Crosshair,
  ShieldAlert,
  Clock,
} from 'lucide-react';

export const ManualCheckinModal = ({
  isOpen,
  onClose,
  onSuccess,
  initialCoords = null,
  onStartPickOnMap = null,
}) => {
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState('existing'); // 'existing' | 'custom'
  const [selectedPlace, setSelectedPlace] = useState(null);

  // Custom Place fields
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState('Cafe');
  const [lat, setLat] = useState(initialCoords ? initialCoords[0] : 40.7128);
  const [lon, setLon] = useState(initialCoords ? initialCoords[1] : -74.006);

  // Context fields
  const [timestamp, setTimestamp] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [temperature, setTemperature] = useState(25.0);
  const [isRaining, setIsRaining] = useState(false);

  const [loading, setLoading] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [formError, setFormError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setConsentError(false);

    try {
      setLoading(true);
      const isoTimestamp = new Date(timestamp).toISOString();

      let checkinPayload = {
        timestamp: isoTimestamp,
        temperature: Number(temperature),
        is_raining: isRaining,
      };

      if (mode === 'existing') {
        if (!selectedPlace) {
          setFormError('Please search and select a venue first.');
          setLoading(false);
          return;
        }
        checkinPayload.place_id = selectedPlace.place_id;
        checkinPayload.lat = selectedPlace.lat;
        checkinPayload.lon = selectedPlace.lon;
      } else {
        if (!customName.trim()) {
          setFormError('Please enter a place name.');
          setLoading(false);
          return;
        }
        checkinPayload.place_name = customName.trim();
        checkinPayload.category = customCategory;
        checkinPayload.lat = Number(lat);
        checkinPayload.lon = Number(lon);
      }

      const res = await api.createCheckin(checkinPayload);
      addToast(
        `Recorded check-in at ${
          mode === 'existing' ? selectedPlace.name : customName
        }!`,
        'success'
      );
      if (onSuccess) {
        onSuccess(res.checkin);
      }
      onClose();
    } catch (err) {
      if (err.status === 403 || err.message?.includes('consent')) {
        setConsentError(true);
      } else {
        setFormError(err.message || 'Failed to record check-in.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-150">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="bg-white dark:bg-stone-900 rounded-2xl max-w-md w-full border border-black/[0.08] dark:border-white/[0.08] shadow-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.06] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <PlusCircle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display font-bold text-sm text-stone-900 dark:text-stone-100">
                Log Manual Check-in
              </h3>
              <p className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
                Appends to local SQLite WAL & broadcasts over WebSocket
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Consent Block Alert (HTTP 403) */}
        {consentError && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-stone-900 dark:text-stone-100 text-xs space-y-2"
          >
            <div className="flex items-center gap-1.5 font-display font-bold text-amber-600 dark:text-amber-400">
              <ShieldAlert className="w-4 h-4" />
              <span>DPDP Consent Gate Active</span>
            </div>
            <p className="text-[11px] font-sans text-stone-600 dark:text-stone-300 leading-relaxed">
              This persona currently has location tracking revoked. Under DPDP sovereignty rules, write operations to trajectory tables are blocked until consent is granted.
            </p>
            <button
              onClick={() => {
                onClose();
                navigate('/privacy');
              }}
              className="flex items-center gap-1 font-mono font-bold text-amber-600 dark:text-amber-400 hover:underline text-[11px]"
            >
              <span>Authorize in Privacy Vault</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}

        {formError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-mono">
            {formError}
          </div>
        )}

        {/* Mode Selector */}
        <div className="flex rounded-xl bg-stone-100 dark:bg-stone-800 p-1 text-xs font-mono">
          <button
            type="button"
            onClick={() => setMode('existing')}
            className={`flex-1 py-1.5 rounded-lg transition-all font-semibold ${
              mode === 'existing'
                ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs'
                : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            Existing Venue
          </button>
          <button
            type="button"
            onClick={() => setMode('custom')}
            className={`flex-1 py-1.5 rounded-lg transition-all font-semibold ${
              mode === 'custom'
                ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs'
                : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            Custom Coordinates
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'existing' ? (
            <div className="space-y-2">
              <label className="block text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Search Venue
              </label>
              <PlaceSearchInput
                onSelectPlace={(p) => setSelectedPlace(p)}
                placeholder="Type venue name ('Third Wave', 'Indiranagar')..."
              />
              {selectedPlace && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-stone-900 dark:text-stone-100 flex items-center justify-between">
                  <div>
                    <span className="font-display font-bold">{selectedPlace.name}</span>
                    <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono">
                      {selectedPlace.category} • H3: {selectedPlace.h3_cell}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-stone-500 dark:text-stone-400">
                    {selectedPlace.lat.toFixed(4)}, {selectedPlace.lon.toFixed(4)}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1">
                  Place Name
                </label>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Starbucks Church Street"
                  className="w-full px-3 py-1.5 text-xs font-sans rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1">
                    Category
                  </label>
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-sans rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="Cafe">Cafe</option>
                    <option value="Office">Office</option>
                    <option value="Home">Home</option>
                    <option value="Gym">Gym</option>
                    <option value="Restaurant">Restaurant</option>
                    <option value="Metro Station">Metro Station</option>
                    <option value="Park">Park</option>
                    <option value="Shopping Mall">Shopping Mall</option>
                    <option value="Custom">Custom</option>
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Coordinates
                    </label>
                    {onStartPickOnMap && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onStartPickOnMap();
                        }}
                        className="text-[10px] font-mono text-emerald-500 hover:underline flex items-center gap-1"
                      >
                        <Crosshair className="w-3 h-3" />
                        Pick on Map
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      step="0.0001"
                      value={lat}
                      onChange={(e) => setLat(e.target.value)}
                      className="w-1/2 px-2 py-1.5 text-xs font-mono rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                      title="Latitude"
                    />
                    <input
                      type="number"
                      step="0.0001"
                      value={lon}
                      onChange={(e) => setLon(e.target.value)}
                      className="w-1/2 px-2 py-1.5 text-xs font-mono rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                      title="Longitude"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Context Options */}
          <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.06] space-y-3">
            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-500" />
                <span>Visit Timestamp</span>
              </label>
              <input
                type="datetime-local"
                value={timestamp}
                onChange={(e) => setTimestamp(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1 flex items-center gap-1.5">
                  <Thermometer className="w-3.5 h-3.5 text-amber-500" />
                  <span>Temperature (°C)</span>
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={temperature}
                  onChange={(e) => setTemperature(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="pt-4">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-mono text-stone-700 dark:text-stone-300 select-none">
                  <input
                    type="checkbox"
                    checked={isRaining}
                    onChange={(e) => setIsRaining(e.target.checked)}
                    className="rounded text-cyan-600 focus:ring-cyan-500 h-4 w-4 bg-stone-100 dark:bg-stone-800"
                  />
                  <CloudRain className="w-4 h-4 text-cyan-500" />
                  <span>Is Raining</span>
                </label>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl text-xs font-mono text-stone-500 hover:text-stone-900 dark:hover:text-stone-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-xl text-xs font-mono font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition-all disabled:opacity-50 flex items-center gap-2"
            >
              {loading ? (
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Commit Check-in</span>
                </>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export default ManualCheckinModal;
