import React from "react";

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error("Application render error:", error.message);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full flex items-center justify-center p-6 bg-[var(--claude-bg)] text-[var(--claude-text)]">
          <div className="w-full max-w-[400px] rounded-2xl border border-[var(--claude-border)] bg-[var(--claude-surface)] p-6 text-center space-y-3 shadow-sm">
            <h1 className="font-serif text-[20px] font-medium">
              Terjadi kesalahan tampilan
            </h1>
            <p className="text-[13.5px] leading-relaxed text-[var(--claude-text-muted)]">
              Halaman mengalami gangguan tak terduga. Muat ulang untuk melanjutkan sesi Anda.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center h-10 px-5 rounded-full bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] text-white text-[13.5px] font-medium transition-colors"
            >
              Muat Ulang
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
