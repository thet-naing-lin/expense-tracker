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

export function Header({
  userEmail,
  isDemoMode,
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
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs sm:h-9 sm:w-9">
            <Wallet className="h-4 w-4 text-emerald-400 sm:h-4.5 sm:w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                LedgerFlow
              </span>
              {isDemoMode && (
                <span className="hidden rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 sm:inline-block">
                  Demo
                </span>
              )}
            </div>
            <p className="hidden truncate text-xs text-slate-500 sm:block">
              {userEmail}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <label htmlFor="global-currency-select" className="sr-only">
            Display currency
          </label>
          <div className="relative flex items-center">
            <Globe
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-500"
              aria-hidden="true"
            />
            <select
              id="global-currency-select"
              aria-label="Display currency"
              disabled={currencyDisabled}
              value={displayCurrency}
              onChange={(e) => onChangeDisplayCurrency(e.target.value)}
              className="h-9 cursor-pointer rounded-xl border border-slate-200 bg-slate-50 py-0 pr-2 pl-7 text-xs leading-9 font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-white focus:border-slate-900 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:pr-2.5 sm:pl-7.5 sm:text-sm"
            >
              {CURRENCY_LIST.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onOpenCurrencySettings}
            aria-label="Currency settings"
            title="Currency Settings & Exchange Rates"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 sm:px-3 sm:text-sm"
          >
            <SlidersHorizontal className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <span className="hidden lg:inline">Rates</span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            aria-label="Export expenses"
            title="Export CSV / JSON"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 sm:px-3 sm:text-sm"
          >
            <Download className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <span className="hidden lg:inline">Export</span>
          </button>

          {!isDemoMode && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              aria-label="Sync expenses"
              title="Refresh & sync from Supabase"
              className="hidden h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 sm:inline-flex"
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
            className="hidden h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 md:inline-flex"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Expense</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            aria-label={isDemoMode ? 'Exit demo' : 'Sign out'}
            title={isDemoMode ? 'Exit Demo Mode' : 'Sign Out'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
