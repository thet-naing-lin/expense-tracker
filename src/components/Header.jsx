import {
  Download,
  Globe,
  LogOut,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import { CURRENCY_LIST } from '../lib/constants.js';
import { ThemeToggle } from './ThemeToggle.jsx';

export function Header({
  userEmail,
  isDemoMode,
  theme = 'light',
  onToggleTheme,
  displayCurrency,
  currencyDisabled,
  onChangeDisplayCurrency,
  onOpenCurrencySettings,
  onOpenExport,
  onOpenAddExpense,
  onRefresh,
  isRefreshing,
  onSignOut,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs sm:h-9 sm:w-9 dark:bg-slate-800 dark:ring-1 dark:ring-slate-700">
            <Wallet className="h-4 w-4 text-emerald-400 sm:h-4.5 sm:w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base dark:text-slate-100">
                LedgerFlow
              </span>
              {isDemoMode && (
                <span className="hidden rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 sm:inline-block dark:bg-amber-950/70 dark:text-amber-300">
                  Demo
                </span>
              )}
            </div>
            <p className="hidden truncate text-xs text-slate-500 sm:block dark:text-slate-400">
              {userEmail}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <label htmlFor="global-currency-select" className="sr-only">
            Display currency
          </label>
          <div className="relative flex items-center">
            <Globe
              className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-500 sm:left-2.5 dark:text-slate-400"
              aria-hidden="true"
            />
            <select
              id="global-currency-select"
              aria-label="Display currency"
              disabled={currencyDisabled}
              value={displayCurrency}
              onChange={(e) => onChangeDisplayCurrency(e.target.value)}
              className="h-9 cursor-pointer rounded-xl border border-slate-200 bg-slate-50 py-0 pr-1.5 pl-6.5 text-xs leading-9 font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-white focus:border-slate-900 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:pr-2.5 sm:pl-7.5 sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:focus:border-emerald-500"
            >
              {CURRENCY_LIST.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code}
                </option>
              ))}
            </select>
          </div>

          <ThemeToggle theme={theme} onToggle={onToggleTheme} />

          <button
            type="button"
            onClick={onOpenCurrencySettings}
            aria-label="Currency settings"
            title="Currency Settings & Exchange Rates"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 sm:px-3 sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
          >
            <SlidersHorizontal className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <span className="hidden lg:inline">Rates</span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            aria-label="Export expenses"
            title="Export CSV / JSON"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 sm:px-3 sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
          >
            <Download className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <span className="hidden lg:inline">Export</span>
          </button>

          {!isDemoMode && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              aria-label="Sync expenses"
              title="Refresh & sync from Supabase"
              className="hidden h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 sm:inline-flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700"
            >
              <RefreshCw
                className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAddExpense}
            className="hidden h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 md:inline-flex dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Expense</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            aria-label={isDemoMode ? 'Exit demo' : 'Sign out'}
            title={isDemoMode ? 'Exit Demo Mode' : 'Sign Out'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-800/70 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
