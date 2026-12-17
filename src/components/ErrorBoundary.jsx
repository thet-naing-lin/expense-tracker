import { Component } from 'react';
import { getInitialLanguage, TRANSLATIONS } from '../lib/i18n.js';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      const lang = getInitialLanguage();
      const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
      const fallback = TRANSLATIONS.en;
      const t = (key) => dict[key] ?? fallback[key] ?? key;

      return (
        <div
          role="alert"
          className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 p-6 dark:bg-slate-900"
        >
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {t('errorBoundaryTitle')}
          </h1>
          <p className="max-w-md text-center text-sm text-slate-600 dark:text-slate-400">
            {t('errorBoundaryDescription')}
          </p>
          <pre className="max-w-md overflow-auto rounded-lg bg-slate-100 p-4 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {this.state.error?.message || String(this.state.error)}
          </pre>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
            >
              {t('errorBoundaryTryAgain')}
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {t('errorBoundaryReloadPage')}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
