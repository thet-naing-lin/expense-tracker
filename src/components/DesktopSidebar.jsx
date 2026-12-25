import {
  ArrowUpDown,
  Banknote,
  BarChart3,
  Coins,
  Layers,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  PiggyBank,
  ReceiptText,
  SlidersHorizontal,
  Tag,
  Target,
  Wallet,
} from 'lucide-react';
import { useI18n } from '../lib/I18nContext.jsx';
import { Tooltip } from './Tooltip.jsx';
import { DesktopAccountMenu } from './header/DesktopAccountMenu.jsx';

export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'ledgerflow-sidebar-collapsed';

export function getInitialSidebarCollapsed() {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function persistSidebarCollapsed(collapsed) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SIDEBAR_COLLAPSED_STORAGE_KEY,
      collapsed ? '1' : '0'
    );
  } catch {
    // Ignore storage errors (private browsing, quota exceeded)
  }
}

const VIEW_ITEMS = [
  { id: 'expenses', labelKey: 'tabExpenses', icon: ReceiptText, hasBadge: true },
  { id: 'income', labelKey: 'tabIncome', icon: Banknote, requiredModule: 'income' },
  { id: 'budget', labelKey: 'tabBudget', icon: Target },
  { id: 'analytics', labelKey: 'tabAnalytics', icon: BarChart3 },
  { id: 'savings', labelKey: 'tabSavings', icon: PiggyBank },
  { id: 'gold', labelKey: 'tabGold', icon: Coins, requiredModule: 'gold' },
  { id: 'all', labelKey: 'tabAll', icon: LayoutGrid },
];

/**
 * Persistent collapsible left sidebar for laptop and desktop viewports (lg+).
 */
export function DesktopSidebar({
  activeTab,
  onSelectTab,
  expenseCount = 0,
  collapsed = false,
  onToggleCollapsed,
  modules = null,
  workspaceMode = 'simple',
  userEmail,
  isDemoMode,
  onOpenCategories,
  onOpenCurrencySettings,
  onOpenExport,
  onOpenPreferences,
  onOpenUserGuide,
  onOpenAccount,
  onOpenAnalytics,
  onSignOut,
}) {
  const { t } = useI18n();

  const visibleViewItems = VIEW_ITEMS.filter((item) => {
    if (!item.requiredModule || !modules) return true;
    return Boolean(modules[item.requiredModule]);
  });

  const modeBadgeLabel =
    workspaceMode === 'advanced'
      ? t('modeAdvancedTitle')
      : workspaceMode === 'custom'
        ? t('modeCustomBadge')
        : t('modeSimpleTitle');

  const manageItems = [
    {
      id: 'categories',
      label: t('categoriesBtn'),
      ariaLabel: t('manageCategoriesLabel'),
      icon: Tag,
      onClick: onOpenCategories,
    },
    {
      id: 'rates',
      label: t('ratesBtn'),
      ariaLabel: t('currencySettingsLabel'),
      icon: SlidersHorizontal,
      onClick: onOpenCurrencySettings,
    },
    {
      id: 'export',
      label: t('importExportBtn'),
      ariaLabel: t('importExportLabel'),
      icon: ArrowUpDown,
      onClick: onOpenExport,
    },
    ...(onOpenPreferences
      ? [
          {
            id: 'preferences',
            label: t('preferencesNavBtn'),
            ariaLabel: `${t('preferencesNavBtn')} (${modeBadgeLabel})`,
            badge: modeBadgeLabel,
            icon: Layers,
            onClick: onOpenPreferences,
          },
        ]
      : []),
  ];

  return (
    <aside
      aria-label={t('sidebarNavAria')}
      data-testid="desktop-sidebar"
      data-collapsed={collapsed ? 'true' : 'false'}
      className={`sticky top-0 z-20 hidden h-dvh shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 ease-out lg:flex dark:border-slate-800 dark:bg-slate-900 ${
        collapsed ? 'w-[68px]' : 'w-60'
      }`}
    >
      {/* Brand + Collapse Toggle */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-slate-200 dark:border-slate-800 ${
          collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-4'
        }`}
      >
        {!collapsed && (
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-emerald-600/25 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {t('appName')}
              </span>
              {isDemoMode && (
                <span className="shrink-0 rounded-[4px] border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {t('demoBadge')}
                </span>
              )}
            </div>
          </div>
        )}

        <Tooltip
          content={
            collapsed ? t('expandSidebarLabel') : t('collapseSidebarLabel')
          }
          placement="right"
        >
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={
              collapsed ? t('expandSidebarLabel') : t('collapseSidebarLabel')
            }
            aria-expanded={!collapsed}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </Tooltip>
      </div>

      {/* Scrollable Navigation Groups */}
      <div
        className={`flex-1 space-y-5 overflow-y-auto py-4 ${
          collapsed ? 'px-2.5' : 'px-3'
        }`}
      >
        {/* Views */}
        <nav aria-label={t('sidebarViewsLabel')} className="space-y-1">
          {!collapsed && (
            <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {t('sidebarViewsLabel')}
            </p>
          )}
          {visibleViewItems.map((item) => {
            const Icon = item.icon;
            const label = t(item.labelKey);
            const isActive = activeTab === item.id;
            return (
              <Tooltip
                key={item.id}
                content={
                  item.hasBadge ? `${label} (${expenseCount})` : label
                }
                placement="right"
                disabled={!collapsed}
                className="block w-full"
              >
                <button
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={collapsed ? label : undefined}
                  className={`flex h-9 w-full items-center rounded-[4px] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                    collapsed
                      ? 'justify-center px-0'
                      : 'justify-between gap-2 px-2.5'
                  } ${
                    isActive
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-1 dark:ring-emerald-500/40'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </span>
                  {!collapsed && item.hasBadge && (
                    <span
                      className={`shrink-0 rounded-[4px] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white dark:bg-emerald-500/30 dark:text-emerald-200'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {expenseCount}
                    </span>
                  )}
                </button>
              </Tooltip>
            );
          })}
        </nav>

        {/* Manage / Tools */}
        <nav
          aria-label={t('toolsSection')}
          data-tour="header-tools-desktop"
          className="space-y-1 border-t border-slate-100 pt-4 dark:border-slate-800"
        >
          {!collapsed && (
            <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {t('sidebarManageLabel')}
            </p>
          )}
          {manageItems.map((item) => {
            const Icon = item.icon;
            return (
              <Tooltip
                key={item.id}
                content={item.ariaLabel}
                placement="right"
                disabled={!collapsed}
                className="block w-full"
              >
                <button
                  type="button"
                  onClick={item.onClick}
                  aria-label={item.ariaLabel}
                  className={`flex h-9 w-full items-center rounded-[4px] text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100 ${
                    collapsed ? 'justify-center px-0' : 'justify-between gap-2 px-2.5'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500"
                      aria-hidden="true"
                    />
                    {!collapsed && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </span>
                  {!collapsed && item.badge && (
                    <span
                      className={`shrink-0 rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${
                        workspaceMode === 'advanced'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : workspaceMode === 'custom'
                            ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              </Tooltip>
            );
          })}
        </nav>
      </div>

      {/* Footer Account Menu */}
      <div
        className={`shrink-0 border-t border-slate-200 py-3 dark:border-slate-800 ${
          collapsed ? 'px-2.5' : 'px-3'
        }`}
      >
        <DesktopAccountMenu
          userEmail={userEmail}
          isDemoMode={isDemoMode}
          variant="sidebar"
          collapsed={collapsed}
          onOpenUserGuide={onOpenUserGuide}
          onOpenAccount={onOpenAccount}
          onOpenAnalytics={onOpenAnalytics}
          onSignOut={onSignOut}
        />
      </div>
    </aside>
  );
}
