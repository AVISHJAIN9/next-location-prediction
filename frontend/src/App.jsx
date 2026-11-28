import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { WebSocketProvider } from './context/WebSocketContext';
import AppLayout from './components/layout/AppLayout';
import ErrorBoundary from './components/common/ErrorBoundary';
import RouteNavTracker from './components/common/RouteNavTracker';

// Resilient lazy loader handling network blips and stale build chunks
function lazyRetry(componentImport) {
  return React.lazy(async () => {
    const pageHasAlreadyBeenForceRefreshed = JSON.parse(
      window.sessionStorage.getItem('page-has-been-force-refreshed') || 'false'
    );
    try {
      const component = await componentImport();
      window.sessionStorage.setItem('page-has-been-force-refreshed', 'false');
      return component;
    } catch (error) {
      if (!pageHasAlreadyBeenForceRefreshed) {
        window.sessionStorage.setItem('page-has-been-force-refreshed', 'true');
        window.location.reload();
        return { default: () => null };
      }
      throw error;
    }
  });
}

// Route-level code splitting via resilient lazyRetry
const LoginPage = lazyRetry(() => import('./pages/LoginPage'));
const RegisterPage = lazyRetry(() => import('./pages/RegisterPage'));
const PrivacyConsentPage = lazyRetry(() => import('./pages/PrivacyConsentPage'));
const InsightsPage = lazyRetry(() => import('./pages/InsightsPage'));
const HistoryMapPage = lazyRetry(() => import('./pages/HistoryMapPage'));
const PredictionPage = lazyRetry(() => import('./pages/PredictionPage'));
const DashboardPage = lazyRetry(() => import('./pages/DashboardPage'));

// Fast skeleton loading indicator shown immediately on cold route navigation
const RouteSkeletonFallback = () => (
  <div className="w-full h-full min-h-[350px] p-6 flex flex-col justify-center items-center font-mono">
    <div className="flex flex-col items-center gap-3">
      <div className="w-7 h-7 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      <span className="text-xs text-stone-400 dark:text-zinc-500">Loading spatial view...</span>
    </div>
  </div>
);

// Protected Route Guard
const ProtectedRoute = ({ children, title = 'Application View' }) => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-100 dark:bg-obsidian-950">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-mono text-stone-500 dark:text-zinc-400">Validating session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <AppLayout>
      <ErrorBoundary fallbackTitle={title}>
        <Suspense fallback={<RouteSkeletonFallback />}>{children}</Suspense>
      </ErrorBoundary>
    </AppLayout>
  );
};

// Public Route Guard (Redirects to /predict if authenticated)
const PublicRoute = ({ children, title = 'Authentication' }) => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-100 dark:bg-obsidian-950">
        <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/predict" replace />;
  }

  return (
    <ErrorBoundary fallbackTitle={title}>
      <Suspense fallback={<RouteSkeletonFallback />}>{children}</Suspense>
    </ErrorBoundary>
  );
};

export const App = () => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <WebSocketProvider>
            <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <RouteNavTracker />
              <Routes>
                {/* Public Auth Routes */}
                <Route
                  path="/login"
                  element={
                    <PublicRoute title="Login Credentials View">
                      <LoginPage />
                    </PublicRoute>
                  }
                />
                <Route
                  path="/register"
                  element={
                    <PublicRoute title="Account Registration View">
                      <RegisterPage />
                    </PublicRoute>
                  }
                />

                {/* Protected Application Routes */}
                <Route
                  path="/map"
                  element={
                    <ProtectedRoute title="3D History Map & Commute Replay">
                      <HistoryMapPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/insights"
                  element={
                    <ProtectedRoute title="Mobility DNA & Circadian Studio">
                      <InsightsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/predict"
                  element={
                    <ProtectedRoute title="Spatial Prediction & Counterfactual Studio">
                      <PredictionPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute title="Model Telemetry & Architecture Topology">
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/privacy"
                  element={
                    <ProtectedRoute title="Privacy Vault & Consent Manager">
                      <PrivacyConsentPage />
                    </ProtectedRoute>
                  }
                />

                {/* Default Fallback Redirects */}
                <Route path="/" element={<Navigate to="/predict" replace />} />
                <Route path="*" element={<Navigate to="/predict" replace />} />
              </Routes>
            </BrowserRouter>
          </WebSocketProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;
