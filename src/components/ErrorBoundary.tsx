import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error?.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(message) as { error?: string; path?: string };
      if (parsed?.error) {
        message = parsed.path ? `${parsed.error} (${parsed.path})` : parsed.error;
      }
    } catch {
      // Plain error message
    }
    return {
      hasError: true,
      message,
    };
  }

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#07080d] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl bg-[#0b0d14] border border-[#eef0f5]/12 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" strokeWidth={1.75} />
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold text-[#eef0f5]">
                  Connection or account sync error
                </h2>
                <p className="text-xs text-[#a1a7b3] leading-relaxed break-words">
                  {this.state.message}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-white px-4 py-2.5 text-xs font-semibold cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
                Reload game
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
