import { useRef, useState } from 'react';
import {
  ArrowUpDown,
  Globe,
  Menu,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Tag,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { CURRENCY_LIST } from '../lib/constants.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { useScrollLock } from '../lib/useScrollLock.js';
import { CustomSelect } from './CustomSelect.jsx';
import { LanguageSelect } from './LanguageSelect.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';
import { Tooltip } from './Tooltip.jsx';
import { DesktopAccountMenu } from './header/DesktopAccountMenu.jsx';
import { MobileNavDrawer } from './header/MobileNavDrawer.jsx';
import { useMenuNavigation } from './header/useMenuNavigation.js';

export function Header({
  userEmail,
  isDemoMode,
  isOnline = true,
  pendingSyncCount = 0,
  theme = 'light',
  onToggleTheme,
  displayCurrency,
  currencyDisabled,
  onChangeDisplayCurrency,
  onOpenCategories,
  onOpenCurrencySettings,
  onOpenExport,
  onOpenImport,
  onOpenUserGuide,
  onOpenAccount,
  onOpenAnalytics,
  onOpenAddExpense,
  onRefresh,
  isRefreshing,
  onSignOut,
}) {
  const { t, tCurrency } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useScrollLock(mobileMenuOpen);

  const menuTriggerRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const mobileBackdropRef = useRef(null);

  const {
    handleTriggerClick: handleMobileTriggerClick,
    handleTriggerKeyDown: handleMobileTriggerKeyDown,
    handleMenuKeyDown: handleMobileMenuKeyDown,
  } = useMenuNavigation({
    isOpen: mobileMenuOpen,
    onOpenChange: setMobileMenuOpen,
    triggerRef: menuTriggerRef,
    menuRef: mobileMenuRef,
    containerRefs: [menuTriggerRef, mobileMenuRef, mobileBackdropRef],
    trapTabsInMenu: true,
  });

  function runAndCloseMobile(action) {
    setMobileMenuOpen(false);
    action();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-2 px-4 py-1.5 sm:h-16 sm:gap-3 sm:px-6 sm:py-0">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-emerald-600/25 bg-emerald-50 text-emerald-700 sm:h-9 sm:w-9 dark:border-emerald-500/35 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Wallet
              className="h-4 w-4 sm:h-4.5 sm:w-4.5"
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0">
            <div className="flex min-w-0 flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:gap-2">
              <span className="max-w-full truncate text-sm font-bold leading-tight tracking-tight text-slate-900 sm:text-base dark:text-slate-100">
                {t('appName')}
              </span>
              {isDemoMode && (
                <span className="hidden shrink-0 rounded-[4px] border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700 sm:inline-flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {t('demoBadge')}
                </span>
              )}
              {!isDemoMode && !isOnline && (
                <span
                  data-testid="offline-status-badge"
                  title={
                    pendingSyncCount > 0
                      ? `${t('offlineBadge')} · ${t('syncPendingBadge', { count: pendingSyncCount })}`
                      : t('offlineBadge')
                  }
                  className="inline-flex max-w-full shrink-0 items-center gap-1 rounded-[4px] border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <WifiOff
                    className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3"
                    aria-hidden="true"
                  />
                  <span className="truncate">{t('offlineBadge')}</span>
                  {pendingSyncCount > 0 && (
                    <span className="shrink-0 rounded-[4px] bg-slate-200 px-1 py-px text-[10px] leading-none tabular-nums dark:bg-slate-700">
                      {pendingSyncCount}
                    </span>
                  )}
                </span>
              )}
              {!isDemoMode && isOnline && pendingSyncCount > 0 && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={isRefreshing}
                  data-testid="pending-sync-badge"
                  className="inline-flex max-w-full shrink-0 items-center gap-1 rounded-[4px] border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-slate-800 transition hover:bg-slate-200 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <RefreshCw
                    className={`h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3 ${isRefreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {isRefreshing
                      ? t('syncingBadge')
                      : t('syncPendingBadge', { count: pendingSyncCount })}
                  </span>
                </button>
              )}
            </div>
            <p className="hidden max-w-[140px] truncate text-xs text-slate-500 xl:block 2xl:max-w-[180px] dark:text-slate-400">
              {userEmail}
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Desktop tool links (xl+ so tablet & laptop never crowd the brand) */}
          <nav
            aria-label={t('toolsSection')}
            data-tour="header-tools-desktop"
            className="hidden items-center gap-0.5 xl:flex"
          >
            <Tooltip content={t('manageCategoriesLabel')} placement="bottom">
              <button
                type="button"
                onClick={onOpenCategories}
                aria-label={t('manageCategoriesLabel')}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 xl:text-sm dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <Tag
                  className="h-4 w-4 text-slate-400 dark:text-slate-400"
                  aria-hidden="true"
                />
                <span>{t('categoriesBtn')}</span>
              </button>
            </Tooltip>

            <Tooltip content={t('currencySettingsLabel')} placement="bottom">
              <button
                type="button"
                onClick={onOpenCurrencySettings}
                aria-label={t('currencySettingsLabel')}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 xl:text-sm dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <SlidersHorizontal
                  className="h-4 w-4 text-slate-400 dark:text-slate-400"
                  aria-hidden="true"
                />
                <span>{t('ratesBtn')}</span>
              </button>
            </Tooltip>

            <Tooltip content={t('importExportLabel')} placement="bottom">
              <button
                type="button"
                onClick={onOpenExport}
                aria-label={t('importExportLabel')}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 xl:text-sm dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <ArrowUpDown
                  className="h-4 w-4 text-slate-400 dark:text-slate-400"
                  aria-hidden="true"
                />
                <span>{t('importExportBtn')}</span>
              </button>
            </Tooltip>
          </nav>

          <div
            className="hidden h-5 w-px bg-slate-200 xl:block dark:bg-slate-800"
            aria-hidden="true"
          />

          {/* Display Currency Select (always 1 tap on mobile, tablet & desktop) */}
          <div data-tour="header-currency" className="inline-flex">
            <label htmlFor="global-currency-select" className="sr-only">
              {t('displayCurrencyLabel')}
            </label>
            <CustomSelect
              id="global-currency-select"
              ariaLabel={t('displayCurrencyLabel')}
              value={displayCurrency}
              onChange={onChangeDisplayCurrency}
              disabled={currencyDisabled}
              icon={Globe}
              variant="soft"
              size="sm"
              align="right"
              minMenuWidth={196}
              textClassName="text-xs font-semibold sm:text-sm"
              options={CURRENCY_LIST.map((currency) => ({
                value: currency.code,
                triggerLabel: currency.code,
                label: currency.code,
                description: tCurrency(currency.code, currency.name),
              }))}
            />
          </div>

          {/* Desktop Language Pill (hidden on < xl via wrapper so PillSelect's inline-flex doesn't override) */}
          <div className="hidden xl:flex">
            <LanguageSelect />
          </div>

          {/* Theme Toggle (always 1 tap) */}
          <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="ghost" />

          {/* Laptop & Desktop Sync */}
          {!isDemoMode && (
            <Tooltip content={t('syncExpensesLabel')} placement="bottom">
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                aria-label={t('syncExpensesLabel')}
                className="hidden h-9 w-9 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 lg:inline-flex dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </Tooltip>
          )}

          {/* Primary CTA (tablet & desktop — mobile uses bottom FAB) */}
          <button
            type="button"
            data-tour="add-expense-desktop"
            onClick={onOpenAddExpense}
            className="hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-emerald-600 px-3.5 text-sm font-semibold text-white transition hover:bg-emerald-700 md:inline-flex dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t('addExpense')}</span>
          </button>

          <DesktopAccountMenu
            userEmail={userEmail}
            isDemoMode={isDemoMode}
            onOpenUserGuide={onOpenUserGuide}
            onOpenAccount={onOpenAccount}
            onOpenAnalytics={onOpenAnalytics}
            onSignOut={onSignOut}
          />

          {/* Phone, Tablet & Laptop Menu Trigger */}
          <button
            ref={menuTriggerRef}
            type="button"
            data-tour="header-menu-mobile"
            onClick={handleMobileTriggerClick}
            onKeyDown={handleMobileTriggerKeyDown}
            aria-label={mobileMenuOpen ? t('closeMenuLabel') : t('openMenuLabel')}
            aria-expanded={mobileMenuOpen}
            aria-haspopup="menu"
            className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-xl bg-slate-100/90 text-slate-700 transition hover:bg-slate-200/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 lg:w-auto lg:px-3 xl:hidden dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-emerald-400/60"
          >
            {mobileMenuOpen ? (
              <X className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            ) : (
              <Menu className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden text-xs font-semibold lg:inline">
              {t('toolsBtn')}
            </span>
          </button>
        </div>
      </div>

      <MobileNavDrawer
        isOpen={mobileMenuOpen}
        menuRef={mobileMenuRef}
        backdropRef={mobileBackdropRef}
        userEmail={userEmail}
        isDemoMode={isDemoMode}
        pendingSyncCount={pendingSyncCount}
        isRefreshing={isRefreshing}
        onClose={() => setMobileMenuOpen(false)}
        onMenuKeyDown={handleMobileMenuKeyDown}
        onRunAction={runAndCloseMobile}
        onOpenCategories={onOpenCategories}
        onOpenCurrencySettings={onOpenCurrencySettings}
        onOpenImport={onOpenImport}
        onOpenExport={onOpenExport}
        onRefresh={onRefresh}
        onOpenUserGuide={onOpenUserGuide}
        onOpenAccount={onOpenAccount}
        onOpenAnalytics={onOpenAnalytics}
        onSignOut={onSignOut}
      />
    </header>
  );
}
