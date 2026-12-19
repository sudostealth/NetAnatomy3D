import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode | ((error: Error, reset: () => void) => ReactNode);
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) {
      console.warn('[NetAnatomy ErrorBoundary]', error.message, info.componentStack);
    }
  }

  private handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    if (error) {
      if (typeof this.props.fallback === 'function') {
        return this.props.fallback(error, this.handleReset);
      }
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }
      return (
        <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-white/10 bg-[#0d1424] p-6 text-center text-slate-200">
          <p className="font-display text-sm font-semibold text-amber-300">
            3D / Interactive Viewport Paused
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            {error.message || 'Browser graphics context unavailable.'}
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="mt-3 rounded-md border border-cyan-400/40 bg-cyan-400/15 px-3.5 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-400/25"
          >
            Retry View
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
