import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { getCategoryMeta } from '../../lib/constants.js';
import { formatMoney } from '../../lib/currency.js';
import { useI18n } from '../../lib/I18nContext.jsx';
import { CategoryIcon } from '../CategoryIcon.jsx';
import { CustomSelect } from '../CustomSelect.jsx';

/**
 * Savings sub-form inside ExpenseModal: deposit/withdrawal toggle, monthly/extra source,
 * goal pot selector with live balances, and withdrawal expense follow-up options.
 */
export function SavingsFieldsSection({
  savingsType,
  onSelectSavingsType,
  savingsSource,
  onChangeSavingsSource,
  savingsGoalId,
  onChangeSavingsGoalId,
  savingsGoals,
  goalsSummary,
  getPotBalanceInDisplay,
  selectedPotBalance,
  isInsufficientPot,
  displayCurrency,
  isNewSavingsWithdrawal,
  alsoRecordExpense,
  onChangeAlsoRecordExpense,
  spendingCategories,
  effectiveWithdrawalCategory,
  onChangeWithdrawalCategory,
  customCategories,
}) {
  const { t, tc } = useI18n();

  return (
    <div className="space-y-3 rounded-2xl border border-cyan-200 bg-cyan-50/50 p-3.5 dark:border-cyan-900/60 dark:bg-cyan-950/30">
      <div>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-cyan-900 dark:text-cyan-300">
          {t('savingsActionLabel')}
        </span>
        <div
          className="grid grid-cols-2 gap-2"
          role="radiogroup"
          aria-label={t('savingsTxTypeGroupAria')}
        >
          <button
            type="button"
            role="radio"
            aria-checked={savingsType === 'deposit'}
            onClick={() => onSelectSavingsType('deposit')}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition ${
              savingsType === 'deposit'
                ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('depositPlus')}</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={savingsType === 'withdrawal'}
            onClick={() => onSelectSavingsType('withdrawal')}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition ${
              savingsType === 'withdrawal'
                ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('withdrawMinus')}</span>
          </button>
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-cyan-900 dark:text-cyan-300">
          {t('savingsSourceLabel')}
        </span>
        <div
          className="grid grid-cols-2 gap-2"
          role="radiogroup"
          aria-label={t('savingsSourceLabel')}
        >
          <button
            type="button"
            role="radio"
            aria-checked={savingsSource === 'monthly'}
            onClick={() => onChangeSavingsSource('monthly')}
            className={`flex h-10 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition ${
              savingsSource === 'monthly'
                ? 'border-cyan-700 bg-cyan-700 text-white shadow-xs dark:border-cyan-500 dark:bg-cyan-500 dark:text-slate-950'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <span className="truncate">{t('monthlySavingSource')}</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={savingsSource === 'extra'}
            onClick={() => onChangeSavingsSource('extra')}
            className={`flex h-10 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition ${
              savingsSource === 'extra'
                ? 'border-violet-600 bg-violet-600 text-white shadow-xs dark:border-violet-500 dark:bg-violet-500 dark:text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <span className="truncate">{t('extraSavingSource')}</span>
          </button>
        </div>
        <p className="mt-1.5 text-[11px] text-cyan-900/80 dark:text-cyan-200/80">
          {savingsSource === 'extra'
            ? t('extraSavingSourceHint')
            : t('monthlySavingSourceHint')}
        </p>
      </div>

      <div>
        <label
          htmlFor="expense-savings-goal"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-cyan-900 dark:text-cyan-300"
        >
          {t('savingsGoalPotLabel')}
        </label>
        <CustomSelect
          id="expense-savings-goal"
          value={savingsGoalId}
          onChange={onChangeSavingsGoalId}
          variant="cyan"
          size="md"
          className="w-full"
          textClassName="font-medium"
          options={[
            {
              value: '',
              label: goalsSummary
                ? `${t('generalSavingsUnassigned')} (${formatMoney(getPotBalanceInDisplay(''), displayCurrency)})`
                : t('generalSavingsUnassigned'),
            },
            ...savingsGoals.map((goal) => {
              const potBal = getPotBalanceInDisplay(goal.id);
              return {
                value: goal.id,
                label:
                  potBal !== null
                    ? `${goal.name} (${goal.currency}) — ${formatMoney(potBal, displayCurrency)}`
                    : `${goal.name} (${goal.currency})`,
              };
            }),
          ]}
        />
        {savingsType === 'withdrawal' && selectedPotBalance !== null && (
          <p
            className={`tabular-nums mt-1.5 text-[11px] font-medium ${
              isInsufficientPot
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-cyan-900/80 dark:text-cyan-200/80'
            }`}
          >
            {t('availableInPotLabel', {
              amount: formatMoney(
                Math.max(0, selectedPotBalance),
                displayCurrency
              ),
            })}
          </p>
        )}
      </div>

      {isNewSavingsWithdrawal && (
        <div className="space-y-2.5 rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 dark:border-amber-900/60 dark:bg-amber-950/25">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-amber-900 dark:text-amber-300">
            {t('withdrawFollowUpTitle')}
          </span>

          <div className="rounded-lg p-1 transition hover:bg-amber-100/50 dark:hover:bg-amber-900/20">
            <label
              htmlFor="withdraw-also-spend"
              className="flex cursor-pointer items-start gap-2.5"
            >
              <input
                id="withdraw-also-spend"
                type="checkbox"
                aria-describedby="withdraw-also-spend-hint"
                checked={alsoRecordExpense}
                onChange={(e) => onChangeAlsoRecordExpense(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500 dark:border-amber-700 dark:bg-slate-800"
              />
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {t('withdrawAlsoSpendLabel')}
              </span>
            </label>
            <p
              id="withdraw-also-spend-hint"
              className="pl-6.5 text-[11px] text-slate-600 dark:text-slate-400"
            >
              {t('withdrawAlsoSpendHint')}
            </p>
          </div>

          {alsoRecordExpense && (
            <div className="pl-6">
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {t('withdrawSpendCategoryLabel')}
              </span>
              <div
                className="grid grid-cols-3 gap-1.5"
                role="radiogroup"
                aria-label={t('withdrawSpendCategoryLabel')}
              >
                {spendingCategories.map((cat) => {
                  const active = effectiveWithdrawalCategory === cat;
                  const meta = getCategoryMeta(cat, customCategories);
                  const displayCat = meta.isCustom
                    ? meta.label
                    : tc(meta.label);
                  const activeClasses = meta.isCustom
                    ? 'border-slate-900 bg-slate-100 text-slate-900 ring-1 ring-slate-900/20 dark:border-emerald-500 dark:bg-slate-800 dark:text-slate-100'
                    : `${meta.bgClass} ${meta.textClass} ${meta.borderClass} ring-1 ring-slate-900/15 dark:ring-white/25`;

                  return (
                    <button
                      key={cat}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onChangeWithdrawalCategory(cat)}
                      className={`flex h-9 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition ${
                        active
                          ? activeClasses
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700'
                      }`}
                    >
                      <CategoryIcon
                        category={cat}
                        customCategories={customCategories}
                        className="h-3 w-3 shrink-0"
                        style={meta.isCustom ? { color: meta.color } : undefined}
                      />
                      <span className="truncate">{displayCat}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
