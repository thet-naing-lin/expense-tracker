import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  ChevronDown,
  Link2,
} from 'lucide-react';
import {
  getCategoryMeta,
  INCOME_SOURCE_PRESETS,
  INCOME_SOURCE_TRANSLATION_KEYS,
} from '../../lib/constants.js';
import { formatMoney } from '../../lib/currency.js';
import { formatExpenseDate, getIncomeUnallocatedAmount } from '../../lib/expenses.js';
import { useI18n } from '../../lib/I18nContext.jsx';
import { CategoryIcon } from '../CategoryIcon.jsx';
import { CustomSelect } from '../CustomSelect.jsx';
import { Tooltip } from '../Tooltip.jsx';

/**
 * Savings sub-form inside ExpenseModal: deposit/withdrawal toggle, monthly/extra source,
 * goal pot selector with live balances, deposit-to-income linking, and withdrawal follow-up options.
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
  isNewSavingsDeposit,
  depositIncomeMode,
  onChangeDepositIncomeMode,
  depositIncomeSource,
  onSelectDepositIncomePreset,
  onChangeDepositIncomeSource,
  depositIncomeTotal,
  onChangeDepositIncomeTotal,
  depositLinkedIncomeId,
  onChangeDepositLinkedIncomeId,
  eligibleIncomes = [],
  depositNumericAmount = 0,
  depositCurrency = displayCurrency,
  linkedIncome = null,
  hasLinkedBudgetDeduction = false,
  alsoDeductFromBudget = false,
  onChangeAlsoDeductFromBudget,
  budgetTotal = 0,
  budgetRemaining = 0,
  hasActiveBudget = false,
  deductAmountInDisplay = 0,
  exceedsTotalBudget = false,
  isNewSavingsWithdrawal,
  alsoRecordExpense,
  onChangeAlsoRecordExpense,
  spendingCategories,
  effectiveWithdrawalCategory,
  onChangeWithdrawalCategory,
  customCategories,
  savingsPotsEnabled = true,
  incomeEnabled = true,
  isExistingOrPreset = false,
}) {
  const { t, tc, locale } = useI18n();
  const [showAdvancedLinks, setShowAdvancedLinks] = useState(false);

  const hasActiveCrossLink =
    (isNewSavingsDeposit &&
      (depositIncomeMode !== 'none' || alsoDeductFromBudget)) ||
    (isNewSavingsWithdrawal && alsoRecordExpense);
  const showCrossLinks = showAdvancedLinks || hasActiveCrossLink;
  const showPotAndSource =
    savingsPotsEnabled ||
    isExistingOrPreset ||
    Boolean(linkedIncome) ||
    hasLinkedBudgetDeduction;
  const hasValidDeposit =
    Number.isFinite(depositNumericAmount) && depositNumericAmount > 0;
  const parsedIncomeTotal =
    String(depositIncomeTotal || '').trim() === ''
      ? 0
      : Number(depositIncomeTotal);
  const showNewIncomeSplitPreview =
    isNewSavingsDeposit &&
    depositIncomeMode === 'new_income' &&
    hasValidDeposit &&
    Number.isFinite(parsedIncomeTotal) &&
    parsedIncomeTotal > depositNumericAmount + 0.0001;
  const selectedExistingIncome =
    eligibleIncomes.find((inc) => inc.id === depositLinkedIncomeId) || null;
  const selectedExistingUnallocated = selectedExistingIncome
    ? getIncomeUnallocatedAmount(selectedExistingIncome)
    : 0;
  const exceedsExistingIncome =
    Boolean(selectedExistingIncome) &&
    hasValidDeposit &&
    selectedExistingIncome.currency === depositCurrency &&
    depositNumericAmount > selectedExistingUnallocated + 0.0001;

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
          <Tooltip content={t('tipSavingsDeposit')}>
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
          </Tooltip>
          <Tooltip content={t('tipSavingsWithdraw')}>
            <button
              type="button"
              role="radio"
              aria-checked={savingsType === 'withdrawal'}
              onClick={() => onSelectSavingsType('withdrawal')}
              className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition ${
                savingsType === 'withdrawal'
                  ? 'border-amber-600 bg-amber-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('withdrawMinus')}</span>
            </button>
          </Tooltip>
        </div>
      </div>

      {showPotAndSource && (
      <div>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-cyan-900 dark:text-cyan-300">
          {t('savingsSourceLabel')}
        </span>
        <div
          className="grid grid-cols-2 gap-2"
          role="radiogroup"
          aria-label={t('savingsSourceLabel')}
        >
          <Tooltip content={t('monthlySavingSourceHint')}>
            <button
              type="button"
              role="radio"
              aria-checked={savingsSource === 'monthly'}
              onClick={() => onChangeSavingsSource('monthly')}
              className={`flex h-10 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition ${
                savingsSource === 'monthly'
                  ? 'border-cyan-700 bg-cyan-700 text-white dark:border-cyan-500 dark:bg-cyan-500 dark:text-slate-950'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <span className="truncate">{t('monthlySavingSource')}</span>
            </button>
          </Tooltip>
          <Tooltip content={t('extraSavingSourceHint')}>
            <button
              type="button"
              role="radio"
              aria-checked={savingsSource === 'extra'}
              onClick={() => onChangeSavingsSource('extra')}
              className={`flex h-10 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition ${
                savingsSource === 'extra'
                  ? 'border-violet-600 bg-violet-600 text-white dark:border-violet-500 dark:bg-violet-500 dark:text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <span className="truncate">{t('extraSavingSource')}</span>
            </button>
          </Tooltip>
        </div>
        <p className="mt-1.5 text-[11px] text-cyan-900/80 dark:text-cyan-200/80">
          {savingsSource === 'extra'
            ? t('extraSavingSourceHint')
            : t('monthlySavingSourceHint')}
        </p>
      </div>
      )}

      {showPotAndSource && (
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
      )}

      {!isNewSavingsDeposit && linkedIncome && savingsType === 'deposit' && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/35 dark:text-emerald-200">
          <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {t('depositLinkedIncomeInfo', {
              source: linkedIncome.source,
              date: formatExpenseDate(linkedIncome.income_date, locale),
            })}
          </span>
        </div>
      )}

      {!isNewSavingsDeposit && hasLinkedBudgetDeduction && savingsType === 'deposit' && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200">
          <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t('depositLinkedBudgetInfo')}</span>
        </div>
      )}

      {showPotAndSource && isNewSavingsDeposit && incomeEnabled && (
        <button
          type="button"
          onClick={() => setShowAdvancedLinks((prev) => !prev)}
          aria-expanded={showCrossLinks}
          className="flex w-full items-center justify-between rounded-xl border border-cyan-200/80 bg-white/70 px-3 py-2 text-xs font-semibold text-cyan-900 transition hover:bg-white dark:border-cyan-800/60 dark:bg-slate-900/50 dark:text-cyan-200 dark:hover:bg-slate-900"
        >
          <span>{t('moreOptionsBtn')}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-cyan-700 transition-transform dark:text-cyan-300 ${
              showCrossLinks ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>
      )}

      {showPotAndSource && isNewSavingsDeposit && (!incomeEnabled || showCrossLinks) && (
        <div className="space-y-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/25">
          {incomeEnabled && (
            <>
              <div className="flex items-center gap-1.5">
                <Banknote
                  className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-300"
                  aria-hidden="true"
                />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900 dark:text-emerald-300">
                  {t('depositIncomeLinkLabel')}
                </span>
              </div>

              <div
                className="grid grid-cols-1 gap-1.5 sm:grid-cols-3"
                role="radiogroup"
                aria-label={t('depositIncomeLinkLabel')}
              >
                {[
                  {
                    value: 'none',
                    label: t('depositLinkNone'),
                    tip: t('depositLinkNoneHint'),
                  },
                  {
                    value: 'new_income',
                    label: t('depositLinkNewIncome'),
                    tip: t('depositLinkNewIncomeHint'),
                  },
                  {
                    value: 'existing_income',
                    label: t('depositLinkExistingIncome'),
                    tip: t('depositLinkExistingIncomeHint'),
                  },
                ].map((option) => {
                  const active = depositIncomeMode === option.value;
                  return (
                    <Tooltip key={option.value} content={option.tip}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onChangeDepositIncomeMode(option.value)}
                        className={`flex h-10 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition sm:h-9 ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">{option.label}</span>
                      </button>
                    </Tooltip>
                  );
                })}
              </div>

              <p className="text-[11px] text-emerald-900/80 dark:text-emerald-200/80">
                {depositIncomeMode === 'new_income'
                  ? t('depositLinkNewIncomeHint')
                  : depositIncomeMode === 'existing_income'
                    ? t('depositLinkExistingIncomeHint')
                    : t('depositLinkNoneHint')}
              </p>
            </>
          )}

          {depositIncomeMode === 'none' && (
            <div
              className={
                incomeEnabled
                  ? 'border-t border-emerald-200/70 pt-2.5 dark:border-emerald-800/60'
                  : undefined
              }
            >
              <div className="rounded-lg p-1 transition hover:bg-emerald-100/50 dark:hover:bg-emerald-900/20">
                <label
                  htmlFor="deposit-deduct-budget"
                  className={`flex items-start gap-2.5 ${
                    hasActiveBudget ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                  }`}
                >
                  <input
                    id="deposit-deduct-budget"
                    type="checkbox"
                    aria-describedby="deposit-deduct-budget-hint"
                    disabled={!hasActiveBudget}
                    checked={Boolean(hasActiveBudget && alsoDeductFromBudget)}
                    onChange={(e) => onChangeAlsoDeductFromBudget?.(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500 disabled:opacity-50 dark:border-emerald-700 dark:bg-slate-800"
                  />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {t('deductFromBudgetLabel')}
                  </span>
                </label>
                <p
                  id="deposit-deduct-budget-hint"
                  className="pl-6.5 text-[11px] text-slate-600 dark:text-slate-400"
                >
                  {hasActiveBudget
                    ? t('deductFromBudgetHint')
                    : t('deductFromBudgetNoBudgetHint')}
                </p>
              </div>

              {hasActiveBudget &&
                alsoDeductFromBudget &&
                deductAmountInDisplay > 0 && (
                  <div className="mt-1.5 space-y-1 pl-6.5">
                    {!exceedsTotalBudget ? (
                      <>
                        <p className="tabular-nums text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                          {t('deductFromBudgetPreview', {
                            before: formatMoney(budgetTotal, displayCurrency),
                            after: formatMoney(
                              Math.max(0, budgetTotal - deductAmountInDisplay),
                              displayCurrency
                            ),
                          })}
                        </p>
                        {deductAmountInDisplay > budgetRemaining + 0.01 && (
                          <p className="tabular-nums text-[11px] font-medium text-amber-700 dark:text-amber-300">
                            {t('deductExceedsRemainingWarning', {
                              remaining: formatMoney(
                                Math.max(0, budgetRemaining),
                                displayCurrency
                              ),
                              over: formatMoney(
                                deductAmountInDisplay - budgetRemaining,
                                displayCurrency
                              ),
                            })}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="tabular-nums text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        {t('deductExceedsTotalBudgetError', {
                          available: formatMoney(
                            Math.max(0, budgetTotal),
                            displayCurrency
                          ),
                        })}
                      </p>
                    )}
                  </div>
                )}
            </div>
          )}

          {depositIncomeMode === 'new_income' && (
            <div className="space-y-2.5 border-t border-emerald-200/70 pt-2.5 dark:border-emerald-800/60">
              <div>
                <label
                  htmlFor="deposit-income-source"
                  className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-emerald-900 dark:text-emerald-300"
                >
                  {t('incomeSourceLabel')}
                </label>
                <div className="mb-1.5 flex flex-wrap gap-1">
                  {INCOME_SOURCE_PRESETS.map((preset) => {
                    const active =
                      String(depositIncomeSource || '').trim().toLowerCase() ===
                      preset.toLowerCase();
                    const labelKey = INCOME_SOURCE_TRANSLATION_KEYS[preset];
                    const label = labelKey ? t(labelKey) : preset;
                    const isMonthlyPreset =
                      preset === 'Salary' || preset === 'Freelance';
                    return (
                      <Tooltip
                        key={preset}
                        content={
                          isMonthlyPreset
                            ? t('tipIncomeSourceMonthly')
                            : t('tipIncomeSourceExtra')
                        }
                      >
                        <button
                          type="button"
                          onClick={() => onSelectDepositIncomePreset(preset)}
                          className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition ${
                            active
                              ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          {label}
                        </button>
                      </Tooltip>
                    );
                  })}
                </div>
                <input
                  id="deposit-income-source"
                  type="text"
                  maxLength={60}
                  required
                  value={depositIncomeSource}
                  onChange={(e) => onChangeDepositIncomeSource(e.target.value)}
                  placeholder={t('incomeSourcePlaceholder')}
                  className="h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-medium text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none md:h-9 md:text-sm dark:border-emerald-800/70 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="deposit-income-total"
                  className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-emerald-900 dark:text-emerald-300"
                >
                  {t('depositIncomeTotalLabel')}
                </label>
                <input
                  id="deposit-income-total"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={depositIncomeTotal}
                  onChange={(e) => onChangeDepositIncomeTotal(e.target.value)}
                  placeholder={
                    hasValidDeposit
                      ? String(depositNumericAmount)
                      : '0'
                  }
                  className="tabular-nums h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none md:h-9 md:text-sm dark:border-emerald-800/70 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                {showNewIncomeSplitPreview ? (
                  <p className="tabular-nums mt-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                    {t('depositIncomeUnallocatedPreview', {
                      total: formatMoney(parsedIncomeTotal, depositCurrency, {
                        preserveDecimals: true,
                      }),
                      saved: formatMoney(depositNumericAmount, depositCurrency, {
                        preserveDecimals: true,
                      }),
                      unallocated: formatMoney(
                        Math.max(0, parsedIncomeTotal - depositNumericAmount),
                        depositCurrency,
                        { preserveDecimals: true }
                      ),
                    })}
                  </p>
                ) : (
                  hasValidDeposit && (
                    <p className="tabular-nums mt-1 text-[11px] text-emerald-900/75 dark:text-emerald-200/75">
                      {t('depositIncomeTotalHint', {
                        deposit: formatMoney(
                          depositNumericAmount,
                          depositCurrency,
                          { preserveDecimals: true }
                        ),
                      })}
                    </p>
                  )
                )}
              </div>
            </div>
          )}

          {depositIncomeMode === 'existing_income' && (
            <div className="border-t border-emerald-200/70 pt-2.5 dark:border-emerald-800/60">
              {eligibleIncomes.length === 0 ? (
                <p className="rounded-xl border border-dashed border-emerald-300/80 bg-white/80 px-3 py-2 text-xs text-slate-600 dark:border-emerald-800/60 dark:bg-slate-900/70 dark:text-slate-300">
                  {t('depositNoEligibleIncomes')}
                </p>
              ) : (
                <div>
                  <label
                    htmlFor="deposit-linked-income"
                    className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-emerald-900 dark:text-emerald-300"
                  >
                    {t('depositSelectExistingIncomeLabel')}
                  </label>
                  <CustomSelect
                    id="deposit-linked-income"
                    value={depositLinkedIncomeId}
                    onChange={onChangeDepositLinkedIncomeId}
                    variant="emerald"
                    size="md"
                    className="w-full"
                    textClassName="font-medium"
                    options={[
                      ...eligibleIncomes.map((inc) => {
                        const left = getIncomeUnallocatedAmount(inc);
                        const formattedLeft = formatMoney(left, inc.currency, {
                          preserveDecimals: true,
                        });
                        return {
                          value: inc.id,
                          label: `${inc.source} · ${formattedLeft}`,
                          description: `${formatExpenseDate(
                            inc.income_date,
                            locale
                          )} · ${t('depositExistingIncomeLeft', {
                            left: formattedLeft,
                          })}`,
                        };
                      }),
                    ]}
                  />
                  {exceedsExistingIncome && (
                    <p className="tabular-nums mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      {t('depositExceedsIncomeUnallocatedError', {
                        available: formatMoney(
                          selectedExistingUnallocated,
                          selectedExistingIncome.currency,
                          { preserveDecimals: true }
                        ),
                      })}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {showPotAndSource && isNewSavingsWithdrawal && (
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
