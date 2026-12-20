import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred while rendering MasalaMart.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('UI ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAF8] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E0E7E2] rounded-xl p-8 text-center">
            <h1 className="text-xl font-semibold text-[#11221A] mb-2">Something went wrong</h1>
            <p className="text-sm text-[#52645B] mb-6 leading-relaxed">
              We ran into a temporary issue loading this view. Please refresh to continue shopping.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#156B3F] text-white hover:bg-[#0F5230] transition-colors cursor-pointer"
            >
              Reload MasalaMart
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
