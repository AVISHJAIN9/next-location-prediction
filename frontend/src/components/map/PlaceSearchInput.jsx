import React, { useState, useEffect, useRef } from 'react';
import api from '../../services/api';
import { Search, MapPin, X, Loader2, ArrowRight } from 'lucide-react';
import { getCategoryColor } from './mapUtils';

export const PlaceSearchInput = ({
  onSelectPlace,
  placeholder = 'Search venues...',
  className = '',
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  // Debounced search (220ms)
  useEffect(() => {
    if (!query.trim() || query.length < 2) {
      setResults([]);
      setLoading(false);
      setSelectedIndex(-1);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const res = await api.searchPlaces({ q: query.trim(), limit: 8 });
        const list = res.places || (Array.isArray(res) ? res : []);
        setResults(list);
        setIsOpen(true);
        setSelectedIndex(0);
      } catch (err) {
        console.warn('Place search error:', err.message);
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [query]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (place) => {
    setQuery(place.name);
    setIsOpen(false);
    if (onSelectPlace) {
      onSelectPlace(place);
    }
  };

  const handleKeyDown = (e) => {
    if (!isOpen || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < results.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : results.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && selectedIndex < results.length) {
        handleSelect(results[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div className={`relative w-full max-w-xs sm:max-w-sm ${className}`} ref={containerRef}>
      <div className="relative flex items-center">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-400 dark:text-zinc-500">
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
          ) : (
            <Search className="w-3.5 h-3.5" />
          )}
        </div>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => query.length >= 2 && setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full pl-9 pr-8 py-1.5 text-xs font-sans rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-white/90 dark:bg-stone-900/90 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/50 backdrop-blur-xl shadow-xs transition-all"
        />
        {query && (
          <button
            onClick={() => {
              setQuery('');
              setResults([]);
              inputRef.current?.focus();
            }}
            className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Autocomplete Dropdown */}
      {isOpen && results.length > 0 && (
        <div className="absolute left-0 right-0 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-white/95 dark:bg-stone-900/95 backdrop-blur-2xl shadow-2xl z-50 p-1 divide-y divide-black/[0.04] dark:divide-white/[0.04] animate-in fade-in duration-100">
          {results.map((place, idx) => {
            const catColor = getCategoryColor(place.category);
            const isHighlighted = idx === selectedIndex;

            return (
              <button
                key={place.place_id || `${place.lat}-${place.lon}-${idx}`}
                onClick={() => handleSelect(place)}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`w-full p-2 text-left rounded-lg transition-colors flex items-center justify-between gap-2 text-xs ${
                  isHighlighted
                    ? 'bg-emerald-500/10 text-stone-900 dark:text-white'
                    : 'hover:bg-stone-100/60 dark:hover:bg-stone-800/60 text-stone-700 dark:text-stone-300'
                }`}
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: catColor }}
                  />
                  <div className="min-w-0">
                    <div className="font-semibold truncate text-[11px] text-stone-900 dark:text-stone-100">
                      {place.name}
                    </div>
                    <div className="text-[10px] text-stone-400 dark:text-zinc-500 font-mono truncate">
                      {place.h3_cell || `${place.lat?.toFixed(3)}, ${place.lon?.toFixed(3)}`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: `${catColor}20`,
                      color: catColor,
                      border: `1px solid ${catColor}40`,
                    }}
                  >
                    {place.category}
                  </span>
                  {isHighlighted && <ArrowRight className="w-3 h-3 text-emerald-500" />}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PlaceSearchInput;
