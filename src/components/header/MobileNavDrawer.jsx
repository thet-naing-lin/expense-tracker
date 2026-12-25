import { createPortal } from 'react-dom';
import {
  BarChart3,
  BookOpen,
  ChevronRight,
  Download,
  Layers,
  LogOut,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Tag,
  Upload,
} from 'lucide-react';
import { LANGUAGES } from '../../lib/i18n.js';
import { useI18n } from '../../lib/I18nContext.jsx';

/**
 * Portal backdrop and popover menu drawer for phone, tablet, and laptop viewports.
 */
export function MobileNavDrawer({
  isOpen,
  menuRef,
  backdropRef,
  userEmail,
  isDemoMode,
  pendingSyncCount = 0,
  isRefreshing,
  onClose,
  onMenuKeyDown,
  onRunAction,
  onOpenCategories,
  onOpenCurrencySettings,
  onOpenImport,
  onOpenExport,
  onRefresh,
  workspaceMode = 'simple',
  onOpenPreferences,
  onOpenUserGuide,
  onOpenAccount,
  onOpenAnalytics,
  onSignOut,
}) {
  const { language, setLanguage, t } = useI18n();

  if (!isOpen) return null;

  const modeBadgeLabel =
    workspaceMode === 'advanced'
      ? t('modeAdvancedTitle')
      : workspaceMode === 'custom'
        ? t('modeCustomBadge')
        : t('modeSimpleTitle');

  return (
    <>
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={backdropRef}
            data-testid="mobile-menu-backdrop"
            className="fixed inset-0 top-14 z-20 touch-none overscroll-none bg-slate-950/30 sm:top-16 lg:hidden dark:bg-slate-950/60"
            aria-hidden="true"
            onClick={onClose}
          />,
          document.body
        )}
      <div
        ref={menuRef}
        role="menu"
        aria-label={t('toolsSection')}
        onKeyDown={onMenuKeyDown}
        className="absolute top-full right-3 left-3 z-40 mt-1.5 rounded-[4px] border border-slate-200 bg-white p-3 sm:right-6 sm:left-auto sm:w-80 lg:hidden dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="border-b border-slate-100 px-2 pb-2.5 dark:border-slate-800">
          <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
            {userEmail}
          </p>
        </div>

        {/* Segmented Language Selector */}
        <div className="py-2.5">
          <p
            id="mobile-menu-language-label"
            className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500"
          >
            {t('languageLabel')}
          </p>
          <div
            role="group"
            aria-labelledby="mobile-menu-language-label"
            className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
          >
            {LANGUAGES.map((lang) => {
              const active = language === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => setLanguage(lang.code)}
                  className={`h-8 rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:focus-visible:ring-emerald-400/60 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {lang.nativeName}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">
          <button
            type="button"
            role="menuitem"
            onClick={() => onRunAction(onOpenCategories)}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
          >
            <span className="flex items-center gap-2.5">
              <Tag className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <span>{t('categoriesBtn')}</span>
            </span>
            <ChevronRight
              className="h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => onRunAction(onOpenCurrencySettings)}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
          >
            <span className="flex items-center gap-2.5">
              <SlidersHorizontal
                className="h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <span>{t('currencySettingsTitle')}</span>
            </span>
            <ChevronRight
              className="h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => onRunAction(onOpenImport || onOpenExport)}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
          >
            <span className="flex items-center gap-2.5">
              <Download
                className="h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <span>{t('importDataBtn')}</span>
            </span>
            <ChevronRight
              className="h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => onRunAction(onOpenExport)}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
          >
            <span className="flex items-center gap-2.5">
              <Upload className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <span>{t('exportBackupTitle')}</span>
            </span>
            <ChevronRight
              className="h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
          </button>

          {!isDemoMode && (
            <button
              type="button"
              role="menuitem"
              disabled={isRefreshing}
              onClick={() => onRunAction(onRefresh)}
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
            >
              <span className="flex items-center gap-2.5">
                <RefreshCw
                  className={`h-4 w-4 text-slate-400 ${
                    isRefreshing ? 'animate-spin' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {pendingSyncCount > 0
                    ? `${t('retrySyncBtn')} (${pendingSyncCount})`
                    : t('syncExpensesLabel')}
                </span>
              </span>
            </button>
          )}
        </div>

        <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">
          {onOpenPreferences && (
            <button
              type="button"
              role="menuitem"
              onClick={() => onRunAction(onOpenPreferences)}
              className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Layers
                  className="h-4 w-4 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
                <span className="truncate">{t('preferencesNavBtn')}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                <span
                  className={`rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${
                    workspaceMode === 'advanced'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : workspaceMode === 'custom'
                        ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {modeBadgeLabel}
                </span>
                <ChevronRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </span>
            </button>
          )}

          {onOpenUserGuide && (
            <button
              type="button"
              role="menuitem"
              onClick={() => onRunAction(onOpenUserGuide)}
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
            >
              <span className="flex items-center gap-2.5">
                <BookOpen
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <span>{t('userGuideBtn')}</span>
              </span>
              <ChevronRight
                className="h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
            </button>
          )}

          {onOpenAccount && (
            <button
              type="button"
              role="menuitem"
              onClick={() => onRunAction(onOpenAccount)}
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
            >
              <span className="flex items-center gap-2.5">
                <ShieldAlert
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <span>{t('accountDataBtn')}</span>
              </span>
              <ChevronRight
                className="h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
            </button>
          )}

          {onOpenAnalytics && (
            <button
              type="button"
              role="menuitem"
              onClick={() => onRunAction(onOpenAnalytics)}
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400/60"
            >
              <span className="flex items-center gap-2.5">
                <BarChart3
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <span>Usage Analytics</span>
              </span>
              <ChevronRight
                className="h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => onRunAction(onSignOut)}
            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 dark:text-rose-400 dark:hover:bg-rose-950/50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{isDemoMode ? t('exitDemo') : t('signOutLabel')}</span>
          </button>
        </div>
      </div>
    </>
  );
}
