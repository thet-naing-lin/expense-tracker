import {
  BarChart3,
  LayoutGrid,
  PiggyBank,
  Plus,
  ReceiptText,
  Target,
} from 'lucide-react';
import { useI18n } from '../lib/I18nContext.jsx';
import { Tooltip } from './Tooltip.jsx';

const TAB_ICONS = {
  expenses: ReceiptText,
  budget: Target,
  analytics: BarChart3,
  savings: PiggyBank,
  all: LayoutGrid,
};

/**
 * Top segmented view switcher for tablet viewports (md to < xl).
 */
export function TabletViewTabs({ activeTab, onSelectTab, expenseCount }) {
  const { t } = useI18n();
  const tabs = [
    { id: 'expenses', label: t('tabExpenses'), badge: expenseCount },
    { id: 'budget', label: t('tabBudget') },
    { id: 'analytics', label: t('tabAnalytics') },
    { id: 'savings', label: t('tabSavings') },
    { id: 'all', label: t('tabAll') },
  ];

  const effectiveTab =
    activeTab === 'gold'
      ? 'savings'
      : activeTab === 'income'
        ? 'budget'
        : activeTab;
  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === effectiveTab)
  );

  return (
    <nav
      aria-label={t('tabletViewSectionsAria')}
      className="hidden items-center justify-between gap-2 rounded-[4px] border border-slate-200 bg-white p-1 md:flex lg:hidden dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="relative grid w-full grid-cols-5 gap-1">
        <span
          aria-hidden="true"
          data-testid="tablet-tab-indicator"
          data-active-index={activeIndex}
          className="tablet-tab-indicator pointer-events-none absolute top-0 bottom-0 left-0 z-0 rounded-[4px] bg-emerald-600 dark:bg-emerald-500/20 dark:ring-1 dark:ring-emerald-500/40"
          style={{
            width: 'calc((100% - 1rem) / 5)',
            transform:
              'translate3d(calc((var(--tab-active-index) + var(--tab-drag-progress, 0)) * (100% + 0.25rem)), 0, 0)',
            '--tab-active-index': activeIndex,
          }}
        />
        {tabs.map((tab) => {
          const Icon = TAB_ICONS[tab.id];
          const isActive = effectiveTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-pressed={isActive}
              className={`relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] px-2 py-2 text-xs font-semibold transition-colors lg:gap-2 lg:px-3 lg:text-sm ${
                isActive
                  ? 'text-white dark:text-emerald-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && (
                <span
                  className={`tabular-nums rounded-[4px] px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-white/20 text-white dark:bg-emerald-500/30 dark:text-emerald-200'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * Fixed thumb-reachable bottom navigation dock + Add button for mobile (< md).
 */
export function MobileBottomBar({ activeTab, onSelectTab, onOpenAdd }) {
  const { t } = useI18n();
  const effectiveTab =
    activeTab === 'all'
      ? 'expenses'
      : activeTab === 'gold'
        ? 'savings'
        : activeTab === 'income'
          ? 'budget'
          : activeTab;
  const items = [
    { type: 'tab', id: 'expenses', label: t('tabExpenses') },
    { type: 'tab', id: 'budget', label: t('tabBudget') },
    { type: 'add', id: 'add' },
    { type: 'tab', id: 'analytics', label: t('tabAnalytics') },
    { type: 'tab', id: 'savings', label: t('tabSavings') },
  ];

  const activeCol = Math.max(
    0,
    items.findIndex((item) => item.type === 'tab' && item.id === effectiveTab)
  );

  return (
    <nav
      aria-label={t('mobileNavigationAria')}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white px-2 pt-1.5 md:hidden dark:border-slate-800 dark:bg-slate-900"
      style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
    >
      <div className="relative mx-auto grid max-w-md grid-cols-5 items-center gap-0.5">
        <span
          aria-hidden="true"
          data-testid="mobile-tab-indicator"
          data-active-col={activeCol}
          className="mobile-tab-indicator pointer-events-none absolute top-1.5 left-0 z-0 flex h-7 items-center justify-center"
          style={{
            width: 'calc((100% - 0.5rem) / 5)',
            transform:
              'translate3d(calc((var(--mobile-active-col) + var(--tab-mobile-drag-col-offset, 0)) * (100% + 0.125rem)), 0, 0)',
            '--mobile-active-col': activeCol,
          }}
        >
          <span className="h-7 w-9 rounded-[4px] bg-emerald-50 ring-1 ring-emerald-600/20 dark:bg-emerald-500/20 dark:ring-emerald-500/30" />
        </span>
        {items.map((item) => {
          if (item.type === 'add') {
            return (
              <div key={item.id} className="relative z-10 flex justify-center">
                <Tooltip content={t('addExpense')}>
                  <button
                    type="button"
                    data-tour="add-expense-mobile"
                    onClick={onOpenAdd}
                    aria-label={t('addExpense')}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-[4px] bg-emerald-600 text-white transition active:scale-95 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    <Plus
                      className="h-5 w-5"
                      aria-hidden="true"
                    />
                  </button>
                </Tooltip>
              </div>
            );
          }

          const Icon = TAB_ICONS[item.id];
          const isActive = effectiveTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-pressed={isActive}
              className={`relative z-10 flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-[4px] py-1.5 text-[10px] font-semibold transition-colors active:scale-95 sm:text-[11px] ${
                isActive
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <span
                className={`flex h-7 w-9 items-center justify-center rounded-[4px] transition-colors ${
                  isActive
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : ''
                }`}
              >
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="max-w-full truncate px-0.5">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
