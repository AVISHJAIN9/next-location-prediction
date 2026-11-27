import { useEffect, useState } from 'react';
import { MapPin, Navigation, Activity, ShieldCheck } from 'lucide-react';

interface HealthData {
  status: string;
  service: string;
  version: string;
  active_model?: string;
}

export default function App() {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        setHealth(data);
        setLoading(false);
      })
      .catch((err) => {
        console.warn('API health check pending:', err);
        setLoading(false);
      });
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur px-6 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-400">
            <Navigation className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Next Location Prediction</h1>
            <p className="text-xs text-slate-400">Trajectory Intelligence & Top-K Classification</p>
          </div>
        </div>

        <div className="flex items-center space-x-4 text-xs">
          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full bg-slate-800 border border-slate-700">
            <Activity className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            <span className="text-slate-300">
              API Status: {loading ? 'Checking...' : health?.status === 'healthy' ? 'Connected' : 'Offline / Mock'}
            </span>
          </div>
          <div className="flex items-center space-x-1.5 text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Auth: Argon2 + Same-Origin Cookies</span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-6 flex flex-col justify-center items-center text-center">
        <div className="max-w-2xl bg-slate-900/40 border border-slate-800 rounded-2xl p-8 shadow-xl">
          <div className="inline-flex p-3 bg-emerald-500/10 text-emerald-400 rounded-xl mb-4">
            <MapPin className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold mb-2">Next Location Prediction Workspace</h2>
          <p className="text-slate-400 text-sm leading-relaxed mb-6">
            Frontend scaffold is operational with React 18, Vite, TypeScript, and Tailwind CSS.
            The system predicts next visit candidates across Foursquare venues and H3 spatial cells.
          </p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-left">
            <div className="p-3 bg-slate-900 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block">Baseline Model</span>
              <span className="text-sm font-semibold text-emerald-400">Markov Chain</span>
            </div>
            <div className="p-3 bg-slate-900 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block">Advanced ML</span>
              <span className="text-sm font-semibold text-sky-400">XGBoost / GRU</span>
            </div>
            <div className="p-3 bg-slate-900 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block">Spatial Engine</span>
              <span className="text-sm font-semibold text-amber-400">Leaflet + H3 (Res 8)</span>
            </div>
            <div className="p-3 bg-slate-900 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400 block">Latency Goal</span>
              <span className="text-sm font-semibold text-purple-400">&lt; 300 ms Warm</span>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 px-6 py-4 text-center text-xs text-slate-500">
        Monorepo Architecture • Vercel Python Serverless + Supabase Postgres
      </footer>
    </div>
  );
}
