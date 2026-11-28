/**
 * Centralized API Client for Next Location Prediction Platform
 * Connects frontend (localhost:5173) to FastAPI backend (localhost:8000)
 */

import { wiretapBus } from './wiretap';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

class ApiClient {
  constructor() {
    this.baseUrl = API_BASE_URL;
    this.onUnauthorized = null;
    this.cache = new Map();
    this.activeRequestsCount = 0;
    this.listeners = new Set();
  }

  setUnauthorizedHandler(handler) {
    this.onUnauthorized = handler;
  }

  subscribeInFlight(listener) {
    this.listeners.add(listener);
    listener(this.activeRequestsCount);
    return () => this.listeners.delete(listener);
  }

  _notifyInFlight() {
    this.listeners.forEach((fn) => {
      try {
        fn(this.activeRequestsCount);
      } catch (e) {}
    });
  }

  clearCache(pattern = null) {
    if (!pattern) {
      this.cache.clear();
      return;
    }
    for (const key of this.cache.keys()) {
      if (key.includes(pattern)) {
        this.cache.delete(key);
      }
    }
  }

  getToken() {
    return localStorage.getItem('nlp_access_token');
  }

  setToken(token) {
    if (token) {
      localStorage.setItem('nlp_access_token', token);
    } else {
      localStorage.removeItem('nlp_access_token');
    }
    this.clearCache();
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const token = this.getToken();
    const method = (options.method || 'GET').toUpperCase();

    // Check client-side stale-time cache for idempotent GET requests
    const cacheKey = `${method}:${endpoint}:${token || 'anon'}`;
    const bypassCache = Boolean(options.bypassCache);
    if (method === 'GET' && !bypassCache) {
      const cached = this.cache.get(cacheKey);
      if (cached && Date.now() < cached.expiresAt) {
        return cached.data;
      }
    }

    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    };

    // Timeout and AbortController integration
    const timeoutMs = options.timeout || 10000;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort(new Error(`Request timeout after ${timeoutMs}ms`));
    }, timeoutMs);

    if (options.signal) {
      options.signal.addEventListener('abort', () => controller.abort());
    }

    const config = {
      ...options,
      headers,
      signal: controller.signal,
    };

    let originalBody = config.body;
    if (config.body && typeof config.body === 'object' && !(config.body instanceof FormData)) {
      config.body = JSON.stringify(config.body);
    }

    this.activeRequestsCount += 1;
    this._notifyInFlight();

    const t0 = performance.now();
    try {
      const response = await fetch(url, config);
      clearTimeout(timeoutId);

      const durationMs = Math.round(performance.now() - t0);
      const serverLatencyRaw = response.headers.get('x-process-time-ms');
      const serverLatencyMs = serverLatencyRaw ? parseFloat(serverLatencyRaw) : null;
      const requestId = response.headers.get('x-request-id');

      // Handle 401 Unauthorized
      if (response.status === 401) {
        this.setToken(null);
        if (this.onUnauthorized) {
          this.onUnauthorized();
        }
      }

      // Handle 429 Rate Limiting with calm retry-after header
      if (response.status === 429) {
        const retryAfter = parseInt(response.headers.get('retry-after') || '5', 10);
        const error = new Error(`Rate limit reached. Retrying in ${retryAfter}s.`);
        error.status = 429;
        error.retryAfter = retryAfter;
        error.isRateLimit = true;
        throw error;
      }

      // Check for empty body / 204 No Content
      if (response.status === 204) {
        wiretapBus.record({
          method,
          path: endpoint,
          fullUrl: url,
          status: 204,
          durationMs,
          serverLatencyMs,
          requestId,
          cacheHit: false,
          requestBody: originalBody,
          responsePreview: null,
        });
        return null;
      }

      const contentType = response.headers.get('content-type');
      let data = null;
      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
      } else {
        data = await response.text();
      }

      const cacheHit = Boolean(
        (data && typeof data === 'object' && data.cache_hit) ||
        response.headers.get('x-cache') === 'HIT'
      );

      wiretapBus.record({
        method,
        path: endpoint,
        fullUrl: url,
        status: response.status,
        durationMs,
        serverLatencyMs,
        requestId,
        cacheHit,
        requestBody: originalBody,
        responsePreview: data,
      });

      if (!response.ok) {
        const errorMessage =
          (data && typeof data === 'object' && data.detail) ||
          (typeof data === 'string' && data) ||
          `Request failed with status ${response.status}`;
        const error = new Error(errorMessage);
        error.status = response.status;
        error.data = data;
        throw error;
      }

      // Cache successful GET responses with sensible staleTime defaults
      if (method === 'GET') {
        let ttl = options.staleTime;
        if (ttl === undefined) {
          if (endpoint.includes('/categories') || endpoint.includes('/demo-users')) {
            ttl = 60000; // 60s
          } else if (endpoint.includes('/auth/me')) {
            ttl = 15000; // 15s
          } else if (endpoint.includes('/history')) {
            ttl = 15000; // 15s
          }
        }
        if (ttl && ttl > 0) {
          this.cache.set(cacheKey, { data, expiresAt: Date.now() + ttl });
        }
      } else {
        // Mutating request: invalidate relevant caches across data stores
        if (
          endpoint.includes('/checkin') ||
          endpoint.includes('/feedback') ||
          endpoint.includes('/privacy') ||
          endpoint.includes('/model-version') ||
          endpoint.includes('/retrain')
        ) {
          this.clearCache('/history');
          this.clearCache('/privacy');
          this.clearCache('/predict');
          this.clearCache('/metrics');
          this.clearCache('/system');
        }
      }

      return data;
    } catch (err) {
      clearTimeout(timeoutId);
      const durationMs = Math.round(performance.now() - t0);

      // Gracefully handle caller-aborted requests
      if (err.name === 'AbortError') {
        throw err;
      }

      if (err.name === 'TypeError' && err.message.includes('fetch')) {
        wiretapBus.record({
          method,
          path: endpoint,
          fullUrl: url,
          status: 503,
          durationMs,
          serverLatencyMs: null,
          requestId: null,
          cacheHit: false,
          requestBody: originalBody,
          responsePreview: { error: 'Network Error / Server Offline' },
        });
        const connError = new Error('Cannot reach backend server. Please ensure FastAPI is running on http://localhost:8000.');
        connError.status = 503;
        throw connError;
      }
      throw err;
    } finally {
      this.activeRequestsCount = Math.max(0, this.activeRequestsCount - 1);
      this._notifyInFlight();
    }
  }

  // --- Auth APIs ---
  async register({ name, email, password }) {
    return this.request('/auth/register', {
      method: 'POST',
      body: { name, email, password },
    });
  }

  async login({ email, password }) {
    return this.request('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
  }

  async getMe() {
    return this.request('/auth/me');
  }

  async getDemoUsers() {
    return this.request('/auth/demo-users');
  }

  async demoSwitch(demoUserId) {
    return this.request(`/auth/demo-switch/${demoUserId}`, {
      method: 'POST',
    });
  }

  // --- Privacy & DPDP APIs ---
  async getConsent() {
    return this.request('/privacy/consent');
  }

  async updateConsent({ location_tracking_allowed, analytics_allowed }) {
    return this.request('/privacy/consent', {
      method: 'PUT',
      body: { location_tracking_allowed, analytics_allowed },
    });
  }

  async deleteMyData({ delete_account = false } = {}) {
    return this.request(`/privacy/my-data?delete_account=${delete_account}`, {
      method: 'DELETE',
    });
  }

  // --- Check-ins & History APIs ---
  async createCheckin(checkinData) {
    return this.request('/checkin', {
      method: 'POST',
      body: checkinData,
    });
  }

  async getHistory(userId, { category, start_date, end_date, limit = 50, offset = 0 } = {}, options = {}) {
    const params = new URLSearchParams();
    if (category) params.append('category', category);
    if (start_date) params.append('start_date', start_date);
    if (end_date) params.append('end_date', end_date);
    params.append('limit', limit);
    params.append('offset', offset);

    return this.request(`/history/${userId}?${params.toString()}`, options);
  }

  getHistoryExportUrl(userId, { start_date, end_date, anonymize = false } = {}) {
    const params = new URLSearchParams();
    if (start_date) params.append('start_date', start_date);
    if (end_date) params.append('end_date', end_date);
    if (anonymize) params.append('anonymize', 'true');
    const qs = params.toString();
    return `${this.baseUrl}/history/${userId}/export${qs ? `?${qs}` : ''}`;
  }

  // --- Places APIs ---
  async searchPlaces({ q, category, limit = 20 } = {}) {
    const params = new URLSearchParams();
    if (q) params.append('q', q);
    if (category) params.append('category', category);
    params.append('limit', limit);
    return this.request(`/places/search?${params.toString()}`);
  }

  async getNearbyPlaces({ lat, lon, k_ring = 1, limit = 20 }) {
    const params = new URLSearchParams();
    params.append('lat', lat);
    params.append('lon', lon);
    params.append('k_ring', k_ring);
    params.append('limit', limit);
    return this.request(`/places/nearby?${params.toString()}`);
  }

  async getPlaceCategories() {
    return this.request('/places/categories');
  }

  // --- Prediction & AI Endpoints ---
  async predictNext({
    user_id,
    top_k = 5,
    current_lat,
    current_lon,
    timestamp,
    model_override,
    include_heatmap = true,
    include_features = true,
  }, options = {}) {
    return this.request('/predict', {
      method: 'POST',
      body: {
        user_id,
        top_k,
        current_lat,
        current_lon,
        timestamp,
        model_override,
        include_heatmap,
        include_features,
      },
      ...options,
    });
  }

  async batchPredict({ user_ids, top_k = 5, timestamp }, options = {}) {
    return this.request('/predict/batch', {
      method: 'POST',
      body: { user_ids, top_k, timestamp },
      ...options,
    });
  }

  async getBatchStatus(jobId, options = {}) {
    return this.request(`/predict/batch/${jobId}`, options);
  }

  async submitFeedback({ prediction_id, is_correct, actual_place_id, comment }, options = {}) {
    return this.request('/feedback', {
      method: 'POST',
      body: { prediction_id, is_correct, actual_place_id, comment },
      ...options,
    });
  }

  // --- Metrics, Models & Admin APIs ---
  async getMetrics(options = {}) {
    return this.request('/metrics', options);
  }

  async getModels(options = {}) {
    return this.request('/admin/models', options);
  }

  async switchModelVersion({ model_version, ab_testing_enabled }, options = {}) {
    return this.request('/admin/model-version', {
      method: 'POST',
      body: { model_version, ab_testing_enabled },
      ...options,
    });
  }

  async triggerRetrain(options = {}) {
    return this.request('/admin/retrain-trigger', {
      method: 'POST',
      ...options,
    });
  }

  async getRetrainStatus(options = {}) {
    return this.request('/admin/retrain-status', options);
  }

  async getTelemetry(options = {}) {
    return this.request('/system/telemetry', options);
  }

  async getSystemDrift(options = {}) {
    return this.request('/system/drift', options);
  }

  async getDrift(options = {}) {
    return this.request('/system/drift', options);
  }

  async getErrorAnalysis(options = {}) {
    return this.request('/metrics/error-analysis', options);
  }

  async getSystemErrors(limit = 50, options = {}) {
    return this.request(`/system/errors?limit=${limit}`, options);
  }

  async getHealth(options = {}) {
    return this.request('/health', options);
  }
}

export const api = new ApiClient();
export default api;
