import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Loader2, Plus, X } from 'lucide-react';
import {
  CURRENCY_LIST,
  getCategoryMeta,
  getSelectableCategories,
} from '../lib/constants.js';
import { convertAmount, formatMoney } from '../lib/currency.js';
import { getTodayLocalDate } from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { useScrollLock } from '../lib/useScrollLock.js';
import { CategoryIcon } from './CategoryIcon.jsx';
import { CustomDatePicker } from './CustomDatePicker.jsx';
import { CustomSelect } from './CustomSelect.jsx';

export function ExpenseModal({
  isOpen,
  editingExpense,
  presetDraft,
  savingsGoals = [],
  goalsSummary = null,
  customCategories = [],
  selectedCategoryOverride = null,
  onOpenManageCategories,
  onSwitchToIncome,
  defaultCurrency,
  displayCurrency,
  exchangeRates,
  onClose,
  onSubmit,
  saving,
}) {
  const { t, tc } = useI18n();
  useScrollLock(isOpen);
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency || 'USD');
  const [category, setCategory] = useState('Food');
  const [savingsType, setSavingsType] = useState('deposit');
  const [savingsSource, setSavingsSource] = useState('monthly');
  const [savingsGoalId, setSavingsGoalId] = useState('');
  const [alsoRecordExpense, setAlsoRecordExpense] = useState(false);
  const [withdrawalExpenseCategory, setWithdrawalExpenseCategory] =
    useState('Other');
  const [expenseDate, setExpenseDate] = useState(getTodayLocalDate());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [prevCategoryOverride, setPrevCategoryOverride] = useState(
    selectedCategoryOverride
  );

  // Sync newly created custom category immediately during render without a flash frame.
  if (selectedCategoryOverride !== prevCategoryOverride) {
    setPrevCategoryOverride(selectedCategoryOverride);
    if (isOpen && selectedCategoryOverride) {
      setCategory(selectedCategoryOverride);
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setAlsoRecordExpense(false);
    setWithdrawalExpenseCategory('Other');
    if (editingExpense) {
      setAmount(String(editingExpense.amount));
      setCurrency(editingExpense.currency);
      setCategory(editingExpense.category);
      setSavingsType(
        editingExpense.savings_type === 'withdrawal' ? 'withdrawal' : 'deposit'
      );
      setSavingsSource(
        editingExpense.savings_source === 'extra' ? 'extra' : 'monthly'
      );
      setSavingsGoalId(editingExpense.savings_goal_id || '');
      setExpenseDate(editingExpense.expense_date);
      setNote(editingExpense.note || '');
    } else if (presetDraft) {
      setAmount('');
      setCurrency(presetDraft.currency || defaultCurrency || 'USD');
      setCategory(presetDraft.category || 'Savings');
      setSavingsType(
        presetDraft.savings_type === 'withdrawal' ? 'withdrawal' : 'deposit'
      );
      setSavingsSource(
        presetDraft.savings_source === 'extra' ? 'extra' : 'monthly'
      );
      setSavingsGoalId(presetDraft.savings_goal_id || '');
      setExpenseDate(getTodayLocalDate());
      setNote('');
    } else {
      setAmount('');
      setCurrency(defaultCurrency || 'USD');
      setCategory('Food');
      setSavingsType('deposit');
      setSavingsSource('monthly');
      setSavingsGoalId('');
      setExpenseDate(getTodayLocalDate());
      setNote('');
    }
  }, [isOpen, editingExpense, presetDraft, defaultCurrency]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  const selectableCategories = getSelectableCategories(customCategories);
  if (
    editingExpense?.category &&
    !selectableCategories.includes(editingExpense.category)
  ) {
    selectableCategories.push(editingExpense.category);
  }

  const numericAmount = Number(amount);
  const showConversionPreview =
    Number.isFinite(numericAmount) &&
    numericAmount > 0 &&
    currency !== displayCurrency;
  const convertedPreview = showConversionPreview
    ? convertAmount(numericAmount, currency, displayCurrency, exchangeRates)
    : 0;
  const isSavingsSelected = category === 'Savings';
  const isNewSavingsWithdrawal =
    !editingExpense && isSavingsSelected && savingsType === 'withdrawal';
  const spendingCategories = selectableCategories.filter(
    (cat) => cat !== 'Savings'
  );
  const effectiveWithdrawalCategory = spendingCategories.includes(
    withdrawalExpenseCategory
  )
    ? withdrawalExpenseCategory
    : spendingCategories[0] || 'Other';

  const editingWithdrawalCredit =
    editingExpense?.category === 'Savings' &&
    editingExpense?.savings_type === 'withdrawal'
      ? convertAmount(
          editingExpense.amount,
          editingExpense.currency,
          displayCurrency,
          exchangeRates
        )
      : 0;
  const editingOriginalPotKey = editingExpense?.savings_goal_id || '';

  function getPotBalanceInDisplay(potId) {
    if (!goalsSummary) return null;
    const base = potId
      ? goalsSummary.goals?.find((g) => g.id === potId)?.netSaved ?? 0
      : goalsSummary.unassignedNetSaved ?? 0;
    return base + (potId === editingOriginalPotKey ? editingWithdrawalCredit : 0);
  }

  function handleSelectSavingsType(nextType) {
    setSavingsType(nextType);
    setError('');
    if (
      nextType === 'withdrawal' &&
      !editingExpense &&
      !presetDraft &&
      !savingsGoalId &&
      goalsSummary
    ) {
      const generalBalance = getPotBalanceInDisplay('');
      if (generalBalance !== null && generalBalance <= 0) {
        const fundedGoals = (goalsSummary.goals || []).filter(
          (g) => g.netSaved > 0
        );
        if (fundedGoals.length === 1) {
          setSavingsGoalId(fundedGoals[0].id);
        }
      }
    }
  }

  const selectedPotBalance = getPotBalanceInDisplay(savingsGoalId || '');
  const withdrawAmountInDisplay =
    isSavingsSelected &&
    savingsType === 'withdrawal' &&
    Number.isFinite(numericAmount) &&
    numericAmount > 0
      ? convertAmount(numericAmount, currency, displayCurrency, exchangeRates)
      : 0;
  const isInsufficientPot =
    Boolean(goalsSummary) &&
    isSavingsSelected &&
    savingsType === 'withdrawal' &&
    withdrawAmountInDisplay > 0 &&
    selectedPotBalance !== null &&
    withdrawAmountInDisplay > selectedPotBalance + 0.01;

  async function handleFormSubmit(e) {
    e.preventDefault();
    setError('');

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError(t('invalidAmountError'));
      return;
    }

    if (!expenseDate) {
      setError(t('missingDateError'));
      return;
    }

    if (isInsufficientPot) {
      const selectedGoal = savingsGoals.find((g) => g.id === savingsGoalId);
      const selectedPotName = selectedGoal
        ? selectedGoal.name
        : t('generalSavingsUnassigned');
      const suggestedGoal = (goalsSummary?.goals || []).find(
        (g) => g.id !== savingsGoalId && g.netSaved + 0.01 >= withdrawAmountInDisplay
      );
      const suggestedUnassigned =
        savingsGoalId &&
        (goalsSummary?.unassignedNetSaved ?? 0) + 0.01 >= withdrawAmountInDisplay;
      const suggested = suggestedGoal
        ? `${suggestedGoal.name} (${formatMoney(suggestedGoal.netSaved, displayCurrency)})`
        : suggestedUnassigned
          ? `${t('generalSavingsUnassigned')} (${formatMoney(goalsSummary.unassignedNetSaved, displayCurrency)})`
          : '';
      setError(
        t('insufficientSavingsPotError', {
          pot: selectedPotName,
          available: formatMoney(Math.max(0, selectedPotBalance), displayCurrency),
          suggested,
        })
      );
      return;
    }

    try {
      await onSubmit({
        amount: numericAmount,
        currency,
        category,
        expense_date: expenseDate,
        note: note.trim(),
        savings_type: isSavingsSelected ? savingsType : 'deposit',
        savings_source: isSavingsSelected ? savingsSource : 'monthly',
        savings_goal_id: isSavingsSelected && savingsGoalId ? savingsGoalId : null,
        ...(isNewSavingsWithdrawal
          ? {
              alsoRecordExpense,
              withdrawalExpenseCategory: alsoRecordExpense
                ? effectiveWithdrawalCategory
                : null,
              alsoAddToBudget: alsoRecordExpense,
            }
          : {}),
      });
    } catch (err) {
      setError(err?.message || 'Failed to save entry.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overscroll-none bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4 dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-2xl sm:p-6 dark:border dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="expense-modal-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {editingExpense
              ? t('editExpenseTitle')
              : isSavingsSelected
                ? savingsType === 'withdrawal'
                  ? t('withdrawSavingsTitle')
                  : t('addSavingsDepositTitle')
                : t('addExpenseTitle')}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!editingExpense && !presetDraft && onSwitchToIncome && (
          <button
            type="button"
            onClick={onSwitchToIncome}
            className="mb-3.5 flex w-full items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100/70 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
          >
            <span>{t('receivedInsteadLink')}</span>
            <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </button>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="expense-amount"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {t('amountLabel')}
              </label>
              <input
                id="expense-amount"
                type="number"
                inputMode="decimal"
                step="any"
                min="0.0001"
                required
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="tabular-nums h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="expense-date"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {t('dateLabel')}
              </label>
              <CustomDatePicker
                id="expense-date"
                ariaLabel={t('dateLabel')}
                value={expenseDate}
                onChange={setExpenseDate}
                align="right"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {t('currencyLabel')}
            </span>
            <div
              className="grid grid-cols-5 gap-1.5"
              role="radiogroup"
              aria-label="Expense currency"
            >
              {CURRENCY_LIST.map((item) => {
                const active = currency === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setCurrency(item.code)}
                    className={`flex h-10 flex-col items-center justify-center rounded-xl border text-xs font-bold transition ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700'
                    }`}
                  >
                    {item.code}
                  </button>
                );
              })}
            </div>
            {showConversionPreview && (
              <p className="tabular-nums mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                ≈{' '}
                <strong className="font-semibold text-slate-700 dark:text-slate-200">
                  {formatMoney(convertedPreview, displayCurrency)}
                </strong>{' '}
                {t('atCurrentRate')}
              </p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                {t('categoryLabel')}
              </span>
              {onOpenManageCategories && (
                <button
                  type="button"
                  onClick={onOpenManageCategories}
                  className="text-xs font-semibold text-cyan-700 hover:text-cyan-900 dark:text-cyan-400 dark:hover:text-cyan-300"
                >
                  {t('manageCustom')}
                </button>
              )}
            </div>
            <div
              className="grid grid-cols-3 gap-2 sm:grid-cols-4"
              role="radiogroup"
              aria-label="Expense category"
            >
              {selectableCategories.map((cat) => {
                const active = category === cat;
                const meta = getCategoryMeta(cat, customCategories);
                const displayCat = meta.isCustom ? meta.label : tc(meta.label);
                const activeClasses = meta.isCustom
                  ? 'border-slate-900 bg-slate-100 text-slate-900 ring-2 ring-slate-900/15 dark:border-emerald-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-white/25'
                  : `${meta.bgClass} ${meta.textClass} ${meta.borderClass} ring-2 ring-slate-900/15 dark:ring-white/25`;

                return (
                  <button
                    key={cat}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setCategory(cat)}
                    className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition ${
                      active
                        ? activeClasses
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700'
                    }`}
                  >
                    <CategoryIcon
                      category={cat}
                      customCategories={customCategories}
                      className="h-3.5 w-3.5 shrink-0"
                      style={meta.isCustom ? { color: meta.color } : undefined}
                    />
                    <span className="truncate">{displayCat}</span>
                  </button>
                );
              })}

              {onOpenManageCategories && (
                <button
                  type="button"
                  onClick={onOpenManageCategories}
                  className="flex h-10 items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-2 text-xs font-semibold text-slate-600 transition hover:border-slate-400 hover:bg-white hover:text-slate-900 dark:border-slate-600 dark:bg-slate-800/40 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('customChip')}</span>
                </button>
              )}
            </div>
          </div>

          {isSavingsSelected && (
            <div className="space-y-3 rounded-2xl border border-cyan-200 bg-cyan-50/50 p-3.5 dark:border-cyan-900/60 dark:bg-cyan-950/30">
              <div>
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-cyan-900 dark:text-cyan-300">
                  {t('savingsActionLabel')}
                </span>
                <div
                  className="grid grid-cols-2 gap-2"
                  role="radiogroup"
                  aria-label="Savings transaction type"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={savingsType === 'deposit'}
                    onClick={() => handleSelectSavingsType('deposit')}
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
                    onClick={() => handleSelectSavingsType('withdrawal')}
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
                    onClick={() => setSavingsSource('monthly')}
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
                    onClick={() => setSavingsSource('extra')}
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
                  onChange={(val) => {
                    setSavingsGoalId(val);
                    setError('');
                  }}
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
                        onChange={(e) => setAlsoRecordExpense(e.target.checked)}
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
                              onClick={() => setWithdrawalExpenseCategory(cat)}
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
                                style={
                                  meta.isCustom ? { color: meta.color } : undefined
                                }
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
          )}

          <div>
            <label
              htmlFor="expense-note"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              {t('noteLabel')}{' '}
              <span className="font-normal normal-case text-slate-400 dark:text-slate-500">
                {t('optionalLabel')}
              </span>
            </label>
            <textarea
              id="expense-note"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isSavingsSelected
                  ? t('notePlaceholderSavings')
                  : t('notePlaceholderExpense')
              }
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
            />
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-11 flex-1 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex h-11 flex-[1.5] items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{editingExpense ? t('saveChanges') : t('saveExpense')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
