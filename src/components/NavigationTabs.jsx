import { BarChart3, LayoutGrid, PiggyBank, Plus, ReceiptText } from 'lucide-react';
import { useI18n } from '../lib/I18nContext.jsx';

const TAB_ICONS = {
  expenses: ReceiptText,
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
    { id: 'analytics', label: t('tabAnalytics') },
    { id: 'savings', label: t('tabSavings') },
    { id: 'all', label: t('tabAll') },
  ];

  return (
    <nav
      aria-label="Tablet view sections"
      className="hidden items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xs md:flex xl:hidden dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="grid w-full grid-cols-4 gap-1.5">
        {tabs.map((tab) => {
          const Icon = TAB_ICONS[tab.id];
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-pressed={isActive}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                isActive
                  ? 'bg-slate-900 text-white shadow-xs dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-1 dark:ring-emerald-500/40'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && (
                <span
                  className={`tabular-nums rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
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
  const effectiveTab = activeTab === 'all' ? 'expenses' : activeTab;
  const tabs = [
    { id: 'expenses', label: t('tabExpenses') },
    { id: 'analytics', label: t('tabAnalytics') },
    { id: 'savings', label: t('tabSavings') },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200/90 bg-white/95 px-2 pt-1.5 backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-slate-900/95"
      style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto grid max-w-md grid-cols-4 items-center gap-1">
        {tabs.map((tab) => {
          const Icon = TAB_ICONS[tab.id];
          const isActive = effectiveTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-pressed={isActive}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition active:scale-95 ${
                isActive
                  ? 'text-slate-900 dark:text-emerald-400'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition ${
                  isActive
                    ? 'bg-slate-900/10 text-slate-900 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : ''
                }`}
              >
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}

        <div className="flex justify-center">
          <button
            type="button"
            onClick={onOpenAdd}
            aria-label={t('addExpense')}
            className="inline-flex h-11 w-full max-w-[84px] items-center justify-center gap-1 rounded-2xl bg-slate-900 px-3 text-xs font-semibold text-white shadow-md shadow-slate-900/20 transition active:scale-95 hover:bg-slate-800 dark:bg-emerald-500 dark:text-slate-950 dark:shadow-emerald-950/40 dark:hover:bg-emerald-400"
          >
            <Plus className="h-4.5 w-4.5 text-emerald-400 dark:text-slate-950" aria-hidden="true" />
            <span>{t('addShort')}</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
