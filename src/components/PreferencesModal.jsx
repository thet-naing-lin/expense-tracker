import {
  Banknote,
  CalendarRange,
  Coins,
  Globe,
  Info,
  Layers,
  PiggyBank,
  Sparkles,
  X,
} from 'lucide-react';
import { useI18n } from '../lib/I18nContext.jsx';
import { ModalShell } from './ModalShell.jsx';

const MODULE_ITEMS = [
  {
    key: 'income',
    icon: Banknote,
    titleKey: 'moduleIncomeTitle',
    descKey: 'moduleIncomeDesc',
  },
  {
    key: 'gold',
    icon: Coins,
    titleKey: 'moduleGoldTitle',
    descKey: 'moduleGoldDesc',
  },
  {
    key: 'advancedBudget',
    icon: CalendarRange,
    titleKey: 'moduleAdvancedBudgetTitle',
    descKey: 'moduleAdvancedBudgetDesc',
  },
  {
    key: 'savingsPots',
    icon: PiggyBank,
    titleKey: 'moduleSavingsPotsTitle',
    descKey: 'moduleSavingsPotsDesc',
  },
  {
    key: 'multiCurrency',
    icon: Globe,
    titleKey: 'moduleMultiCurrencyTitle',
    descKey: 'moduleMultiCurrencyDesc',
  },
];

/**
 * Lets users switch between Simple Mode, Advanced Mode, or toggle individual
 * optional modules without deleting or modifying stored data.
 */
export function PreferencesModal({
  isOpen,
  workspaceMode = 'simple',
  modules = {},
  recordCounts = {},
  onSetModePreset,
  onToggleModule,
  onClose,
}) {
  const { t } = useI18n();

  if (!isOpen) return null;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="preferences-modal-title"
    >
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Layers className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="preferences-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              {t('preferencesTitle')}
            </h2>
            <p className="text-xs leading-snug text-slate-500 dark:text-slate-400">
              {t('preferencesSubtitle')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('closeModalAria')}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4">
        {/* Preset switcher */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('experienceModeLabel')}
            </span>
            {workspaceMode === 'custom' && (
              <span className="rounded-[4px] border border-cyan-200 bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-800 dark:border-cyan-800/70 dark:bg-cyan-950/60 dark:text-cyan-300">
                {t('modeCustomBadge')}
              </span>
            )}
          </div>

          <div
            role="radiogroup"
            aria-label={t('experienceModeLabel')}
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <button
              type="button"
              role="radio"
              aria-checked={workspaceMode === 'simple'}
              onClick={() => onSetModePreset?.('simple')}
              className={`rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                workspaceMode === 'simple'
                  ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600/20 dark:border-emerald-500 dark:bg-emerald-950/40 dark:ring-emerald-500/30'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-slate-600'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t('modeSimpleTitle')}
                </span>
                <span className="rounded-[4px] bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {t('modeSimpleTag')}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {t('modeSimpleDesc')}
              </p>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={workspaceMode === 'advanced'}
              onClick={() => onSetModePreset?.('advanced')}
              className={`rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                workspaceMode === 'advanced'
                  ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600/20 dark:border-emerald-500 dark:bg-emerald-950/40 dark:ring-emerald-500/30'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>{t('modeAdvancedTitle')}</span>
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {t('modeAdvancedDesc')}
              </p>
            </button>
          </div>
        </div>

        {/* Non-destructive note */}
        <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span>{t('preferencesSafeNote')}</span>
        </div>

        {/* Optional Modules list */}
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('optionalModulesLabel')}
          </p>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {MODULE_ITEMS.map(({ key, icon: Icon, titleKey, descKey }) => {
              const enabled = Boolean(modules[key]);
              const count = Number(recordCounts?.[key] || 0);
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2.5 px-3 py-3 sm:gap-3 sm:px-3.5"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                        enabled
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                          : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {t(titleKey)}
                        </span>
                        {count > 0 && (
                          <span className="tabular-nums rounded-[4px] bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {t('moduleSavedRecordsCount', { count })}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-snug text-slate-500 dark:text-slate-400">
                        {t(descKey)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={t(titleKey)}
                    onClick={() => onToggleModule?.(key)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                      enabled
                        ? 'bg-emerald-600 dark:bg-emerald-500'
                        : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                        enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-4 flex justify-end border-t border-slate-100 pt-3 dark:border-slate-800">
        <button
          type="button"
          onClick={onClose}
          className="h-10 w-full rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 sm:h-9 sm:w-auto dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
        >
          {t('doneBtn')}
        </button>
      </div>
    </ModalShell>
  );
}
