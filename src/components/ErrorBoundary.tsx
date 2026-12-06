import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAFAF8] px-4 text-[#161614]">
          <div className="w-full max-w-md rounded-2xl border border-[#E5E3DC] bg-white p-6 text-center shadow-sm">
            <h1 className="font-display text-xl font-semibold text-[#161614]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[#52514B]">
              We hit a snag while updating the page. Please reload to continue ordering.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center justify-center rounded-lg bg-[#1F4E3D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173B2E] cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
