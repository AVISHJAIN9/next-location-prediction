/**
 * Real-Time Client HTTP Telemetry Event Bus
 * Captures, buffers, and distributes metadata for all outbound API requests.
 */

class WiretapBus {
  constructor(maxSize = 60) {
    this.maxSize = maxSize;
    this.records = [];
    this.listeners = new Set();
    this.isPaused = false;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    // Immediately emit current buffer
    listener([...this.records]);
    return () => this.listeners.delete(listener);
  }

  notify() {
    const snapshot = [...this.records];
    this.listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch (err) {
        console.error('Wiretap listener error:', err);
      }
    });
  }

  record(entry) {
    const formatted = {
      id: entry.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: entry.timestamp || new Date().toISOString(),
      method: (entry.method || 'GET').toUpperCase(),
      path: entry.path || '/',
      fullUrl: entry.fullUrl || entry.path || '',
      status: entry.status || 200,
      durationMs: entry.durationMs || 0,
      serverLatencyMs: entry.serverLatencyMs ?? null,
      requestId: entry.requestId || null,
      cacheHit: Boolean(entry.cacheHit),
      requestBody: entry.requestBody || null,
      responsePreview: entry.responsePreview || null,
    };

    if (!this.isPaused) {
      this.records.unshift(formatted);
      if (this.records.length > this.maxSize) {
        this.records.pop();
      }
      this.notify();
    }

    return formatted;
  }

  clear() {
    this.records = [];
    this.notify();
  }

  setPaused(paused) {
    this.isPaused = paused;
  }

  getRecords() {
    return [...this.records];
  }
}

export const wiretapBus = new WiretapBus(60);

/**
 * Formats a captured wiretap call as an executable cURL command.
 */
export function generateCurl(entry) {
  if (!entry) return '';
  let cmd = `curl -X ${entry.method} "${entry.fullUrl || `http://localhost:8000${entry.path}`}"`;
  cmd += ` \\\n  -H "Accept: application/json"`;

  const token = localStorage.getItem('nlp_access_token') || localStorage.getItem('nlp_token');
  if (token) {
    cmd += ` \\\n  -H "Authorization: Bearer ${token}"`;
  }

  if (entry.requestBody && entry.method !== 'GET') {
    cmd += ` \\\n  -H "Content-Type: application/json"`;
    cmd += ` \\\n  -d '${typeof entry.requestBody === 'string' ? entry.requestBody : JSON.stringify(entry.requestBody, null, 2)}'`;
  }

  return cmd;
}
