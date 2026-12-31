import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected UI error occurred.',
    };
  }

  componentDidCatch(error) {
    // Keep visible in console for debugging without crashing whole app
    console.error('CampusNotes UI boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-lg mx-auto px-4 py-16 text-center">
          <div className="bg-white border border-rose-200 rounded-3xl p-8 shadow-lg space-y-4">
            <h1 className="font-editorial text-2xl font-bold text-slate-900">
              Something went wrong on this page
            </h1>
            <p className="text-xs text-rose-700 font-code bg-rose-50 border border-rose-100 rounded-xl p-3">
              {this.state.errorMessage}
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
              >
                Reload Page
              </button>
              <a
                href="/"
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50"
              >
                Go Home
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
