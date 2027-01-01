import React from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(_error: Error): void {
    // Error details are kept in local UI recovery state without external telemetry.
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FCFCFC] text-zinc-900 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center space-y-5 shadow-sm">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-zinc-900">
              Something went wrong
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded-full bg-rose-900 text-white text-sm font-medium hover:bg-rose-950 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload Keepsake</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
