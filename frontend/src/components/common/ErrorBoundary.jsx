import React, { Component } from 'react';
import { AlertTriangle, RefreshCw, Compass, ChevronDown, ChevronUp } from 'lucide-react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      showDetails: false,
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error('ErrorBoundary caught an unhandled exception:', error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  handleGoHome = () => {
    window.location.href = '/map';
  };

  render() {
    if (this.state.hasError) {
      const isWidget = this.props.variant === 'widget';
      const fallbackTitle = this.props.fallbackTitle || 'Component Render Error';

      if (isWidget) {
        return (
          <div className="w-full h-full min-h-[220px] rounded-2xl border border-rose-500/30 bg-rose-500/5 dark:bg-rose-950/20 backdrop-blur-md p-5 flex flex-col items-center justify-center text-center font-mono select-none">
            <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-500 mb-2.5">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100 uppercase tracking-wider mb-1">
              {fallbackTitle}
            </h4>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 max-w-sm mb-3.5 leading-snug font-sans">
              {this.state.error?.message || 'A visual telemetry layer encountered an unexpected render issue.'}
            </p>
            <button
              onClick={this.handleRetry}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold transition-all shadow-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Component</span>
            </button>
          </div>
        );
      }

      return (
        <div className="min-h-[500px] w-full flex flex-col items-center justify-center p-6 sm:p-10 text-center select-none font-mono">
          <div className="max-w-md w-full rounded-2xl glass-hud border border-rose-500/30 bg-white/60 dark:bg-stone-950/80 p-6 sm:p-8 shadow-2xl space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-500">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-widest text-rose-600 dark:text-rose-400 font-bold mb-1">
                Telemetry View Interrupted
              </div>
              <h2 className="text-lg sm:text-xl font-display font-bold text-stone-900 dark:text-stone-100 tracking-tight">
                {fallbackTitle}
              </h2>
              <p className="text-xs font-sans text-stone-500 dark:text-stone-400 mt-1.5 leading-relaxed">
                This page encountered an isolated error. The rest of the platform is safe and operational. You can retry this view without reloading the application.
              </p>
            </div>

            {/* Error Message Box */}
            <div className="p-3 rounded-xl bg-stone-100 dark:bg-stone-900 border border-black/[0.06] dark:border-white/[0.06] text-left text-[11px] text-stone-700 dark:text-stone-300 overflow-x-auto">
              <span className="text-rose-500 font-bold mr-1">Error:</span>
              <span>{this.state.error?.message || 'Unknown render exception'}</span>
            </div>

            {/* Expandable Stack Trace */}
            {this.state.errorInfo && (
              <div className="text-left text-[10px]">
                <button
                  onClick={() => this.setState((prev) => ({ showDetails: !prev.showDetails }))}
                  className="flex items-center gap-1 text-stone-400 hover:text-stone-200 transition-colors"
                >
                  {this.state.showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>{this.state.showDetails ? 'Hide Stack Trace' : 'Show Technical Diagnostics'}</span>
                </button>
                {this.state.showDetails && (
                  <pre className="mt-2 p-3 rounded-lg bg-black/80 text-zinc-400 overflow-x-auto max-h-40 whitespace-pre-wrap leading-tight border border-white/[0.08]">
                    {this.state.errorInfo.componentStack}
                  </pre>
                )}
              </div>
            )}

            {/* Recovery Action Buttons */}
            <div className="pt-2 flex items-center justify-center gap-2.5">
              <button
                onClick={this.handleRetry}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 hover:bg-stone-800 dark:hover:bg-white transition-all shadow-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry View</span>
              </button>

              <button
                onClick={this.handleGoHome}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-black/[0.08] dark:border-white/[0.08] text-stone-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Return to Map</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
