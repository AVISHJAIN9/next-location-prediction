import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { wiretapBus, generateCurl } from '../../services/wiretap';
import {
  Terminal,
  Activity,
  Zap,
  Play,
  Pause,
  Trash2,
  Copy,
  Check,
  X,
  Search,
  Code2,
  Clock,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';

export const ApiWiretapDrawer = ({ isOpen, onClose }) => {
  const [records, setRecords] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [filterText, setFilterText] = useState('');
  const [isPaused, setIsPaused] = useState(false);
  const [activeTab, setActiveTab] = useState('response'); // 'response' | 'request' | 'curl'
  const [copied, setCopied] = useState(false);

  // Subscribe to real-time wiretap bus
  useEffect(() => {
    const unsubscribe = wiretapBus.subscribe((snapshot) => {
      setRecords(snapshot);
      // Auto-select the newest record if none selected or if selected was deleted
      setSelectedId((prev) => {
        if (!prev && snapshot.length > 0) return snapshot[0].id;
        if (prev && !snapshot.some((r) => r.id === prev) && snapshot.length > 0) return snapshot[0].id;
        return prev;
      });
    });
    return unsubscribe;
  }, []);

  // Keyboard shortcut listener: Escape closes wiretap
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const togglePause = () => {
    const nextState = !isPaused;
    setIsPaused(nextState);
    wiretapBus.setPaused(nextState);
  };

  const handleClear = () => {
    wiretapBus.clear();
    setSelectedId(null);
  };

  const filteredRecords = useMemo(() => {
    if (!filterText.trim()) return records;
    const q = filterText.toLowerCase();
    return records.filter(
      (r) =>
        r.path.toLowerCase().includes(q) ||
        r.method.toLowerCase().includes(q) ||
        String(r.status).includes(q) ||
        (r.requestId && r.requestId.toLowerCase().includes(q))
    );
  }, [records, filterText]);

  const selectedRecord = useMemo(() => {
    return records.find((r) => r.id === selectedId) || records[0] || null;
  }, [records, selectedId]);

  // Aggregate telemetry stats
  const stats = useMemo(() => {
    if (records.length === 0) return { count: 0, avgMs: 0, cacheHits: 0, p95Ms: 0 };
    const durations = records.map((r) => r.durationMs).sort((a, b) => a - b);
    const sum = durations.reduce((acc, d) => acc + d, 0);
    const avgMs = Math.round(sum / durations.length);
    const p95Idx = Math.floor(durations.length * 0.95);
    const p95Ms = durations[p95Idx] || durations[durations.length - 1];
    const cacheHits = records.filter((r) => r.cacheHit).length;
    return { count: records.length, avgMs, cacheHits, p95Ms };
  }, [records]);

  const handleCopyCurl = async () => {
    if (!selectedRecord) return;
    const curl = generateCurl(selectedRecord);
    try {
      await navigator.clipboard.writeText(curl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn('Clipboard write failed:', err);
    }
  };

  const getMethodBadgeClass = (method) => {
    switch (method) {
      case 'GET':
        return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30';
      case 'POST':
        return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
      case 'PUT':
      case 'PATCH':
        return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
      case 'DELETE':
        return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
      default:
        return 'bg-stone-500/15 text-stone-300 border-stone-500/30';
    }
  };

  const getStatusBadgeClass = (status) => {
    if (status >= 200 && status < 300) {
      return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
    }
    if (status >= 300 && status < 400) {
      return 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20';
    }
    if (status >= 400 && status < 500) {
      return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
    }
    return 'text-rose-400 bg-rose-500/10 border-rose-500/20';
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 320 }}
          className="fixed bottom-0 left-0 right-0 z-50 h-[360px] sm:h-[400px] bg-obsidian-950/95 backdrop-blur-2xl border-t border-white/[0.12] shadow-2xl flex flex-col font-mono text-zinc-300 select-none"
        >
          {/* Top Control HUD Header */}
          <div className="h-11 px-4 border-b border-white/[0.08] flex items-center justify-between shrink-0 bg-stone-900/60">
            {/* Left: Branding & Status */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-400" />
                <span className="font-display font-bold text-xs tracking-wider uppercase text-zinc-100">
                  HTTP Telemetry Wiretap
                </span>
              </div>

              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-white/[0.06] bg-black/40 text-[10px]">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isPaused ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
                  }`}
                />
                <span className="text-zinc-400 uppercase tracking-widest text-[9px]">
                  {isPaused ? 'Paused' : 'Live Bus'}
                </span>
              </div>

              {/* Quick Stats Pill Strip */}
              <div className="hidden md:flex items-center gap-2 text-[11px] text-zinc-400 border-l border-white/[0.08] pl-3">
                <span>
                  Calls: <strong className="text-zinc-200">{stats.count}</strong>
                </span>
                <span>•</span>
                <span>
                  Avg: <strong className="text-zinc-200">{stats.avgMs}ms</strong>
                </span>
                <span>•</span>
                <span>
                  P95:{' '}
                  <strong className={stats.p95Ms > 300 ? 'text-rose-400' : 'text-emerald-400'}>
                    {stats.p95Ms}ms
                  </strong>
                </span>
                {stats.cacheHits > 0 && (
                  <>
                    <span>•</span>
                    <span className="text-cyan-400 flex items-center gap-1 font-semibold">
                      <Zap className="w-3 h-3 fill-cyan-400/30" />
                      {stats.cacheHits} Hits
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Middle: Path Filter Search Input */}
            <div className="relative w-44 sm:w-64">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Filter path, method..."
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="w-full bg-black/50 border border-white/[0.08] focus:border-emerald-500/50 rounded-lg pl-8 pr-6 py-1 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none transition-colors"
              />
              {filterText && (
                <button
                  onClick={() => setFilterText('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Right: Controls & Dismiss */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={togglePause}
                title={isPaused ? 'Resume live capture' : 'Pause stream'}
                className={`p-1.5 rounded-lg border transition-colors ${
                  isPaused
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                    : 'border-white/[0.08] hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </button>

              <button
                onClick={handleClear}
                title="Clear wiretap buffer"
                className="p-1.5 rounded-lg border border-white/[0.08] hover:bg-white/[0.08] text-zinc-400 hover:text-rose-400 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>

              <div className="w-[1px] h-4 bg-white/[0.1] mx-1" />

              <button
                onClick={onClose}
                title="Close Wiretap (Esc or ⌘J)"
                className="p-1.5 rounded-lg border border-white/[0.08] hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-100 transition-colors flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span className="text-[10px] hidden sm:inline text-zinc-500">⌘J</span>
              </button>
            </div>
          </div>

          {/* Main Body: 2-Column Split */}
          <div className="flex-1 flex min-h-0 overflow-hidden divide-x divide-white/[0.08]">
            {/* Column 1: Outbound Request Stream (40% width) */}
            <div className="w-full sm:w-[42%] flex flex-col h-full bg-black/30">
              <div className="px-3 py-1.5 border-b border-white/[0.06] flex items-center justify-between text-[10px] text-zinc-500 uppercase tracking-wider font-semibold">
                <span>Recent Outbound Requests ({filteredRecords.length})</span>
                <span>Latency / SLA</span>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04]">
                {filteredRecords.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center p-6 text-center text-zinc-500 text-xs">
                    <Activity className="w-6 h-6 mb-2 opacity-40 text-emerald-400" />
                    <span>No requests captured in buffer.</span>
                    <span className="text-[10px] text-zinc-600 mt-1">
                      Interact with the map, run predictions, or switch users to see live HTTP telemetry.
                    </span>
                  </div>
                ) : (
                  filteredRecords.map((r) => {
                    const isSelected = selectedId === r.id;
                    const isOverBudget = r.durationMs > 300;
                    const latencyPct = Math.min(100, Math.round((r.durationMs / 300) * 100));

                    return (
                      <div
                        key={r.id}
                        onClick={() => setSelectedId(r.id)}
                        className={`px-3 py-2 flex items-center justify-between cursor-pointer transition-colors text-xs ${
                          isSelected
                            ? 'bg-emerald-500/10 border-l-2 border-emerald-400'
                            : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        {/* Left: Method, Status, Path */}
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[9px] font-bold shrink-0 ${getMethodBadgeClass(
                              r.method
                            )}`}
                          >
                            {r.method}
                          </span>

                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${getStatusBadgeClass(
                              r.status
                            )}`}
                          >
                            {r.status}
                          </span>

                          <span
                            className="font-mono text-zinc-200 truncate text-[11px]"
                            title={r.path}
                          >
                            {r.path}
                          </span>

                          {r.cacheHit && (
                            <span
                              className="text-cyan-400 text-[10px] shrink-0"
                              title="In-Memory Cache Hit (<1ms)"
                            >
                              ⚡
                            </span>
                          )}
                        </div>

                        {/* Right: Latency & SLA Progress Bar */}
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="w-12 h-1.5 rounded-full bg-white/[0.06] overflow-hidden hidden sm:block">
                            <div
                              className={`h-full ${
                                isOverBudget
                                  ? 'bg-rose-500'
                                  : r.durationMs > 150
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                              }`}
                              style={{ width: `${latencyPct}%` }}
                            />
                          </div>

                          <span
                            className={`text-[11px] tabular-data font-semibold ${
                              isOverBudget ? 'text-rose-400' : 'text-zinc-400'
                            }`}
                          >
                            {r.durationMs}ms
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Column 2: Detailed Payload & Inspection View (58% width) */}
            <div className="flex-1 flex flex-col h-full bg-black/40">
              {selectedRecord ? (
                <>
                  {/* Inspection Header */}
                  <div className="p-3 border-b border-white/[0.06] bg-stone-900/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getMethodBadgeClass(
                          selectedRecord.method
                        )}`}
                      >
                        {selectedRecord.method}
                      </span>
                      <span className="font-mono font-semibold text-zinc-100 break-all">
                        {selectedRecord.path}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${getStatusBadgeClass(
                          selectedRecord.status
                        )}`}
                      >
                        HTTP {selectedRecord.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleCopyCurl}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] text-xs text-zinc-200 transition-colors shadow-2xs"
                        title="Copy as executable cURL command"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-400 text-[11px]">Copied cURL</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-zinc-400" />
                            <span className="text-[11px]">Copy cURL</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Latency and Trace Metadata Ribbon */}
                  <div className="px-3 py-1.5 border-b border-white/[0.04] bg-stone-950/40 flex items-center justify-between text-[10px] text-zinc-400">
                    <div className="flex items-center gap-3">
                      <span>
                        Client RTT:{' '}
                        <strong className="text-zinc-200">{selectedRecord.durationMs}ms</strong>
                      </span>
                      {selectedRecord.serverLatencyMs !== null && (
                        <span>
                          FastAPI Process:{' '}
                          <strong className="text-cyan-400">
                            {selectedRecord.serverLatencyMs}ms
                          </strong>
                        </span>
                      )}
                      <span>
                        SLA:{' '}
                        <strong
                          className={
                            selectedRecord.durationMs <= 300 ? 'text-emerald-400' : 'text-rose-400'
                          }
                        >
                          {selectedRecord.durationMs <= 300 ? 'PASS (<300ms)' : 'BREACH'}
                        </strong>
                      </span>
                    </div>

                    {selectedRecord.requestId && (
                      <div className="flex items-center gap-1 text-[9px] text-zinc-500">
                        <span>REQ:</span>
                        <span className="font-mono text-zinc-400">{selectedRecord.requestId.slice(0, 13)}...</span>
                      </div>
                    )}
                  </div>

                  {/* Sub-tabs: Response Payload | Request Body */}
                  <div className="flex items-center border-b border-white/[0.06] px-3 gap-2 bg-stone-900/20 text-[11px]">
                    <button
                      onClick={() => setActiveTab('response')}
                      className={`py-2 px-2.5 font-semibold transition-colors border-b-2 ${
                        activeTab === 'response'
                          ? 'border-emerald-400 text-emerald-400'
                          : 'border-transparent text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      Response Payload
                    </button>
                    <button
                      onClick={() => setActiveTab('request')}
                      className={`py-2 px-2.5 font-semibold transition-colors border-b-2 ${
                        activeTab === 'request'
                          ? 'border-emerald-400 text-emerald-400'
                          : 'border-transparent text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      Request Body
                    </button>
                    <button
                      onClick={() => setActiveTab('curl')}
                      className={`py-2 px-2.5 font-semibold transition-colors border-b-2 ${
                        activeTab === 'curl'
                          ? 'border-emerald-400 text-emerald-400'
                          : 'border-transparent text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      cURL Script
                    </button>
                  </div>

                  {/* Payload Viewer Body */}
                  <div className="flex-1 overflow-y-auto p-3 font-mono text-[11px] leading-relaxed select-text">
                    {activeTab === 'response' && (
                      <pre className="text-zinc-300 whitespace-pre-wrap break-all">
                        {selectedRecord.responsePreview
                          ? typeof selectedRecord.responsePreview === 'object'
                            ? JSON.stringify(selectedRecord.responsePreview, null, 2)
                            : selectedRecord.responsePreview
                          : '// HTTP 204 No Content'}
                      </pre>
                    )}

                    {activeTab === 'request' && (
                      <pre className="text-zinc-300 whitespace-pre-wrap break-all">
                        {selectedRecord.requestBody
                          ? typeof selectedRecord.requestBody === 'object'
                            ? JSON.stringify(selectedRecord.requestBody, null, 2)
                            : selectedRecord.requestBody
                          : '// No Request Body (GET/HEAD)'}
                      </pre>
                    )}

                    {activeTab === 'curl' && (
                      <pre className="text-emerald-300 whitespace-pre-wrap break-all">
                        {generateCurl(selectedRecord)}
                      </pre>
                    )}
                  </div>
                </>
              ) : (
                <div className="h-full flex items-center justify-center text-zinc-600 text-xs">
                  Select a request from the left stream to inspect headers &amp; payloads
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ApiWiretapDrawer;
