import {
  Download,
  Globe,
  LogOut,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Tag,
  Wallet,
} from 'lucide-react';
import { CURRENCY_LIST } from '../lib/constants.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { LanguageSelect } from './LanguageSelect.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';

export function Header({
  userEmail,
  isDemoMode,
  theme = 'light',
  onToggleTheme,
  displayCurrency,
  currencyDisabled,
  onChangeDisplayCurrency,
  onOpenCategories,
  onOpenCurrencySettings,
  onOpenExport,
  onOpenAddExpense,
  onRefresh,
  isRefreshing,
  onSignOut,
}) {
  const { t } = useI18n();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-3 py-2.5 sm:px-6 md:py-3">
        <div className="mr-auto flex min-w-0 items-center gap-2 sm:gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs sm:h-9 sm:w-9 dark:bg-slate-800 dark:ring-1 dark:ring-slate-700">
            <Wallet className="h-4 w-4 text-emerald-400 sm:h-4.5 sm:w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base dark:text-slate-100">
                {t('appName')}
              </span>
              {isDemoMode && (
                <span className="hidden rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 sm:inline-block dark:bg-amber-950/70 dark:text-amber-300">
                  {t('demoBadge')}
                </span>
              )}
            </div>
            <p className="hidden truncate text-xs text-slate-500 sm:block dark:text-slate-400">
              {userEmail}
            </p>
          </div>
        </div>

        {/* Row 1 right on mobile / far-right on desktop: Currency, Language, Theme, Sign out */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 md:order-3">
          <label htmlFor="global-currency-select" className="sr-only">
            {t('displayCurrencyLabel')}
          </label>
          <div className="relative flex items-center">
            <Globe
              className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-500 sm:left-2.5 dark:text-slate-400"
              aria-hidden="true"
            />
            <select
              id="global-currency-select"
              aria-label={t('displayCurrencyLabel')}
              disabled={currencyDisabled}
              value={displayCurrency}
              onChange={(e) => onChangeDisplayCurrency(e.target.value)}
              className="h-8 cursor-pointer rounded-xl border border-slate-200 bg-slate-50 py-0 pr-1.5 pl-6.5 text-xs leading-8 font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-white focus:border-slate-900 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:h-9 sm:pr-2.5 sm:pl-7.5 sm:text-sm sm:leading-9 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:focus:border-emerald-500"
            >
              {CURRENCY_LIST.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code}
                </option>
              ))}
            </select>
          </div>

          <LanguageSelect compact />

          <ThemeToggle
            theme={theme}
            onToggle={onToggleTheme}
            className="h-8 w-8 sm:h-9 sm:w-9"
          />

          <button
            type="button"
            onClick={onSignOut}
            aria-label={isDemoMode ? t('exitDemoLabel') : t('signOutLabel')}
            title={isDemoMode ? t('exitDemoLabel') : t('signOutLabel')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 sm:h-9 sm:w-9 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-800/70 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Row 2 full-width toolbar on mobile / inline group on desktop */}
        <div className="grid w-full grid-cols-3 gap-1.5 border-t border-slate-100 pt-2 md:order-2 md:flex md:w-auto md:items-center md:gap-1.5 md:border-t-0 md:pt-0 dark:border-slate-800">
          <button
            type="button"
            onClick={onOpenCategories}
            aria-label={t('manageCategoriesLabel')}
            title={t('manageCategoriesLabel')}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 sm:h-9 sm:px-3 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
          >
            <Tag className="h-3.5 w-3.5 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <span className="truncate">{t('categoriesBtn')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCurrencySettings}
            aria-label={t('currencySettingsLabel')}
            title={t('currencySettingsLabel')}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 sm:h-9 sm:px-3 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <span className="truncate">{t('ratesBtn')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            aria-label={t('exportExpensesLabel')}
            title={t('exportExpensesLabel')}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 sm:h-9 sm:px-3 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <span className="truncate">{t('exportBtn')}</span>
          </button>

          {!isDemoMode && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              aria-label={t('syncExpensesLabel')}
              title={t('syncExpensesLabel')}
              className="hidden h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 md:inline-flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700"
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
            <span>{t('addExpense')}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
