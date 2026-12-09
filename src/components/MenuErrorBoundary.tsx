import React from 'react';

interface MenuErrorBoundaryProps {
  children: React.ReactNode;
}

interface MenuErrorBoundaryState {
  hasError: boolean;
}

/**
 * Small boundary around the broadcast menu. A data failure inside the menu
 * shows a quiet message on the same sheet, not a blank screen or a crash.
 * The 3D scene, the race and the rest of the app stay untouched.
 */
export class MenuErrorBoundary extends React.Component<
  MenuErrorBoundaryProps,
  MenuErrorBoundaryState
> {
  public state: MenuErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): MenuErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('Menu data error:', error, info?.componentStack ?? '');
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  public render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="pointer-events-none fixed inset-0 z-20" role="alert">
        <div className="absolute inset-0 bg-[#07080d]" aria-hidden="true" />
        <div className="relative flex h-full w-full items-center justify-center px-6">
          <div className="w-full max-w-md border border-white/[0.09] bg-[#0b0d10] p-6">
            <h2 className="font-display text-[18px] font-bold uppercase tracking-[0.02em] text-[#eef0f5]">
              Timing data unavailable
            </h2>
            <p className="mt-2 text-[12px] leading-relaxed text-[#a1a7b3]">
              The menu could not read the race data. Your save and the track are safe.
            </p>
            <button
              type="button"
              onClick={this.handleRetry}
              className="pointer-events-auto mt-5 border border-white/[0.09] px-3 py-2 text-[11px] font-medium text-[#eef0f5] hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white/60"
            >
              Reload menu
            </button>
          </div>
        </div>
      </div>
    );
  }
}
