import { useEffect, useRef, useState } from 'react';
import { ArrowDownLeft, Loader2, Plus, X } from 'lucide-react';
import {
  CURRENCY_LIST,
  getCategoryMeta,
  getSelectableCategories,
} from '../lib/constants.js';
import { convertAmount, formatMoney } from '../lib/currency.js';
import {
  getEligibleIncomesForDeposit,
  getIncomeUnallocatedAmount,
  getTodayLocalDate,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { ModalShell } from './ModalShell.jsx';
import { CategoryIcon } from './CategoryIcon.jsx';
import { CustomDatePicker } from './CustomDatePicker.jsx';
import { Tooltip } from './Tooltip.jsx';
import { SavingsFieldsSection } from './expenses/SavingsFieldsSection.jsx';

export function ExpenseModal({
  isOpen,
  editingExpense,
  presetDraft,
  savingsGoals = [],
  goalsSummary = null,
  budgetBreakdown = null,
  budgetEntries = [],
  incomes = [],
  expenses = [],
  customCategories = [],
  selectedCategoryOverride = null,
  modules = null,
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
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency || 'USD');
  const [category, setCategory] = useState('Food');
  const [savingsType, setSavingsType] = useState('deposit');
  const [savingsSource, setSavingsSource] = useState('monthly');
  const [savingsGoalId, setSavingsGoalId] = useState('');
  const [alsoRecordExpense, setAlsoRecordExpense] = useState(false);
  const [withdrawalExpenseCategory, setWithdrawalExpenseCategory] =
    useState('Other');
  const [depositIncomeMode, setDepositIncomeMode] = useState('none');
  const [depositIncomeSource, setDepositIncomeSource] = useState('Pocket Money');
  const [depositIncomeTotal, setDepositIncomeTotal] = useState('');
  const [depositLinkedIncomeId, setDepositLinkedIncomeId] = useState('');
  const [alsoDeductFromBudget, setAlsoDeductFromBudget] = useState(false);
  const [savingsSourceTouched, setSavingsSourceTouched] = useState(false);
  const [showCurrencyGrid, setShowCurrencyGrid] = useState(false);
  const [expenseDate, setExpenseDate] = useState(getTodayLocalDate());
  const autoSelectedWithdrawalGoalRef = useRef(false);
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
    setDepositIncomeMode('none');
    setDepositIncomeSource('Pocket Money');
    setDepositIncomeTotal('');
    setDepositLinkedIncomeId('');
    setAlsoDeductFromBudget(false);
    setSavingsSourceTouched(false);
    setShowCurrencyGrid(false);
    autoSelectedWithdrawalGoalRef.current = false;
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

  if (!isOpen) return null;

  const selectableCategories = getSelectableCategories(customCategories);
  if (
    editingExpense?.category &&
    !selectableCategories.includes(editingExpense.category)
  ) {
    selectableCategories.push(editingExpense.category);
  }

  const incomeEnabled = modules ? Boolean(modules.income) : true;
  const savingsPotsEnabled = modules ? Boolean(modules.savingsPots) : true;
  const multiCurrencyEnabled = modules ? Boolean(modules.multiCurrency) : true;
  const shouldShowCurrencyGrid =
    multiCurrencyEnabled ||
    showCurrencyGrid ||
    currency !== displayCurrency ||
    Boolean(editingExpense && editingExpense.currency !== displayCurrency);

  const numericAmount = Number(amount);
  const showConversionPreview =
    Number.isFinite(numericAmount) &&
    numericAmount > 0 &&
    currency !== displayCurrency;
  const convertedPreview = showConversionPreview
    ? convertAmount(numericAmount, currency, displayCurrency, exchangeRates)
    : 0;
  const isSavingsSelected = category === 'Savings';
  const isNewSavingsDeposit =
    !editingExpense && isSavingsSelected && savingsType === 'deposit';
  const isNewSavingsWithdrawal =
    !editingExpense && isSavingsSelected && savingsType === 'withdrawal';
  const eligibleIncomes = getEligibleIncomesForDeposit(incomes, expenses);
  const linkedIncome = editingExpense
    ? incomes.find((inc) => inc.linked_savings_expense_id === editingExpense.id) ||
      null
    : null;
  const hasLinkedBudgetDeduction = Boolean(
    editingExpense &&
      editingExpense.category === 'Savings' &&
      editingExpense.savings_type !== 'withdrawal' &&
      budgetEntries.some(
        (entry) =>
          entry.id === `budget-sav-${editingExpense.id}` &&
          Number(entry.amount) < 0
      )
  );
  const selectedExistingIncome =
    eligibleIncomes.find((inc) => inc.id === depositLinkedIncomeId) || null;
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
      nextType === 'deposit' &&
      !editingExpense &&
      !presetDraft &&
      autoSelectedWithdrawalGoalRef.current
    ) {
      setSavingsGoalId('');
      autoSelectedWithdrawalGoalRef.current = false;
      return;
    }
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
          autoSelectedWithdrawalGoalRef.current = true;
        }
      }
    }
  }

  function handleChangeDepositIncomeMode(nextMode) {
    setDepositIncomeMode(nextMode);
    if (nextMode !== 'none') {
      setAlsoDeductFromBudget(false);
    }
    setError('');
    if (nextMode === 'existing_income' && eligibleIncomes.length > 0) {
      const currentValid = eligibleIncomes.some(
        (inc) => inc.id === depositLinkedIncomeId
      );
      if (!currentValid) {
        const matchCurrency =
          eligibleIncomes.find((inc) => inc.currency === currency) ||
          eligibleIncomes[0];
        setDepositLinkedIncomeId(matchCurrency.id);
        if (matchCurrency.currency !== currency) {
          setCurrency(matchCurrency.currency);
        }
      }
    }
  }

  function handleSelectDepositIncomePreset(preset) {
    setDepositIncomeSource(preset);
    setError('');
    if (!savingsSourceTouched) {
      setSavingsSource(
        preset === 'Salary' || preset === 'Freelance' ? 'monthly' : 'extra'
      );
    }
  }

  function handleChangeDepositLinkedIncomeId(nextId) {
    setDepositLinkedIncomeId(nextId);
    setError('');
    const picked = eligibleIncomes.find((inc) => inc.id === nextId);
    if (picked && picked.currency !== currency) {
      setCurrency(picked.currency);
    }
  }

  function handleSelectCurrency(nextCurrency) {
    setCurrency(nextCurrency);
    setError('');
    if (isNewSavingsDeposit && depositIncomeMode === 'existing_income') {
      const current = eligibleIncomes.find(
        (inc) => inc.id === depositLinkedIncomeId
      );
      if (!current || current.currency !== nextCurrency) {
        const match = eligibleIncomes.find(
          (inc) => inc.currency === nextCurrency
        );
        setDepositLinkedIncomeId(match ? match.id : '');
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
  const activeBudgetTotal = budgetBreakdown?.hasBudget
    ? Number(budgetBreakdown.totalBudget || 0)
    : 0;
  const activeBudgetRemaining = budgetBreakdown?.hasBudget
    ? Number(budgetBreakdown.remaining || 0)
    : 0;
  const deductAmountInDisplay =
    isNewSavingsDeposit &&
    depositIncomeMode === 'none' &&
    alsoDeductFromBudget &&
    Number.isFinite(numericAmount) &&
    numericAmount > 0
      ? convertAmount(numericAmount, currency, displayCurrency, exchangeRates)
      : 0;
  const exceedsTotalBudget =
    isNewSavingsDeposit &&
    depositIncomeMode === 'none' &&
    alsoDeductFromBudget &&
    deductAmountInDisplay > 0 &&
    deductAmountInDisplay > activeBudgetTotal + 0.01;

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

    if (isNewSavingsDeposit && depositIncomeMode === 'new_income') {
      const trimmedIncomeSource = depositIncomeSource.trim();
      if (!trimmedIncomeSource) {
        setError(t('incomeSourceRequiredError'));
        return;
      }
      if (depositIncomeTotal.trim() !== '') {
        const parsedTotal = Number(depositIncomeTotal);
        if (!Number.isFinite(parsedTotal) || parsedTotal + 0.0001 < numericAmount) {
          setError(t('depositIncomeTotalTooLowError'));
          return;
        }
      }
    }

    if (isNewSavingsDeposit && depositIncomeMode === 'existing_income') {
      if (!selectedExistingIncome) {
        setError(t('depositExistingIncomeRequiredError'));
        return;
      }
      const availableUnallocated = getIncomeUnallocatedAmount(selectedExistingIncome);
      if (numericAmount > availableUnallocated + 0.0001) {
        setError(
          t('depositExceedsIncomeUnallocatedError', {
            available: formatMoney(
              availableUnallocated,
              selectedExistingIncome.currency,
              { preserveDecimals: true }
            ),
          })
        );
        return;
      }
    }

    if (
      isNewSavingsDeposit &&
      depositIncomeMode === 'none' &&
      alsoDeductFromBudget &&
      exceedsTotalBudget
    ) {
      setError(
        t('deductExceedsTotalBudgetError', {
          available: formatMoney(Math.max(0, activeBudgetTotal), displayCurrency),
        })
      );
      return;
    }

    const parsedIncomeTotal =
      isNewSavingsDeposit &&
      depositIncomeMode === 'new_income' &&
      depositIncomeTotal.trim() !== ''
        ? Number(depositIncomeTotal)
        : numericAmount;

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
        ...(isNewSavingsDeposit && depositIncomeMode !== 'none'
          ? {
              depositIncomeMode,
              depositIncomeSource: depositIncomeSource.trim().slice(0, 60),
              depositIncomeTotalAmount: parsedIncomeTotal,
              depositLinkedIncomeId:
                depositIncomeMode === 'existing_income'
                  ? selectedExistingIncome?.id || null
                  : null,
            }
          : {}),
        ...(isNewSavingsDeposit &&
        depositIncomeMode === 'none' &&
        alsoDeductFromBudget
          ? { alsoDeductFromBudget: true }
          : {}),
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
      setError(err?.message || t('errSaveEntry'));
    }
  }

  return (
    <ModalShell
      isOpen={isOpen}
      labelledBy="expense-modal-title"
      onClose={onClose}
      disableBackdropClose={saving}
    >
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
          <Tooltip content={t('closeModalAria')}>
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              aria-label={t('closeModalAria')}
              className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-5 w-5" />
            </button>
          </Tooltip>
        </div>

        {!editingExpense && !presetDraft && onSwitchToIncome && incomeEnabled && (
          <Tooltip content={t('tipSwitchToIncome')}>
            <button
              type="button"
              onClick={onSwitchToIncome}
              className="mb-3.5 flex w-full items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100/70 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
            >
              <span>{t('receivedInsteadLink')}</span>
              <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          </Tooltip>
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
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                {t('currencyLabel')}
              </span>
              {!shouldShowCurrencyGrid && (
                <button
                  type="button"
                  onClick={() => setShowCurrencyGrid(true)}
                  className="shrink-0 text-xs font-semibold text-cyan-700 hover:text-cyan-900 dark:text-cyan-400 dark:hover:text-cyan-300"
                >
                  {t('changeCurrencyBtn')}
                </button>
              )}
            </div>
            {shouldShowCurrencyGrid ? (
              <div
                className="grid grid-cols-5 gap-1.5"
                role="radiogroup"
                aria-label={t('expenseCurrencyGroupAria')}
              >
                {CURRENCY_LIST.map((item) => {
                  const active = currency === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => handleSelectCurrency(item.code)}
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
            ) : (
              <button
                type="button"
                onClick={() => setShowCurrencyGrid(true)}
                className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-bold text-slate-800 transition hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600"
              >
                <span className="shrink-0">{currency}</span>
                <span className="min-w-0 truncate font-normal text-slate-500 dark:text-slate-400">
                  {t('displayCurrencyDefaultHint')}
                </span>
              </button>
            )}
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
                <Tooltip content={t('tipManageCustomCategories')}>
                  <button
                    type="button"
                    onClick={onOpenManageCategories}
                    className="text-xs font-semibold text-cyan-700 hover:text-cyan-900 dark:text-cyan-400 dark:hover:text-cyan-300"
                  >
                    {t('manageCustom')}
                  </button>
                </Tooltip>
              )}
            </div>
            <div
              className="grid grid-cols-3 gap-2 sm:grid-cols-4"
              role="radiogroup"
              aria-label={t('expenseCategoryGroupAria')}
            >
              {selectableCategories.map((cat) => {
                const active = category === cat;
                const meta = getCategoryMeta(cat, customCategories);
                const displayCat = meta.isCustom ? meta.label : tc(meta.label);
                const activeClasses = meta.isCustom
                  ? 'border-slate-900 bg-slate-100 text-slate-900 ring-2 ring-slate-900/15 dark:border-emerald-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-white/25'
                  : `${meta.bgClass} ${meta.textClass} ${meta.borderClass} ring-2 ring-slate-900/15 dark:ring-white/25`;

                return (
                  <Tooltip
                    key={cat}
                    content={cat === 'Savings' ? t('tipSavingsCategory') : null}
                  >
                    <button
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
                  </Tooltip>
                );
              })}

              {onOpenManageCategories && (
                <Tooltip content={t('tipAddCustomCategory')}>
                  <button
                    type="button"
                    onClick={onOpenManageCategories}
                    className="flex h-10 items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-2 text-xs font-semibold text-slate-600 transition hover:border-slate-400 hover:bg-white hover:text-slate-900 dark:border-slate-600 dark:bg-slate-800/40 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{t('customChip')}</span>
                  </button>
                </Tooltip>
              )}
            </div>
          </div>

          {isSavingsSelected && (
            <SavingsFieldsSection
              savingsType={savingsType}
              onSelectSavingsType={handleSelectSavingsType}
              savingsSource={savingsSource}
              onChangeSavingsSource={(nextSrc) => {
                setSavingsSource(nextSrc);
                setSavingsSourceTouched(true);
              }}
              savingsGoalId={savingsGoalId}
              onChangeSavingsGoalId={(val) => {
                autoSelectedWithdrawalGoalRef.current = false;
                setSavingsGoalId(val);
                setError('');
              }}
              savingsGoals={savingsGoals}
              goalsSummary={goalsSummary}
              getPotBalanceInDisplay={getPotBalanceInDisplay}
              selectedPotBalance={selectedPotBalance}
              isInsufficientPot={isInsufficientPot}
              displayCurrency={displayCurrency}
              isNewSavingsDeposit={isNewSavingsDeposit}
              depositIncomeMode={depositIncomeMode}
              onChangeDepositIncomeMode={handleChangeDepositIncomeMode}
              depositIncomeSource={depositIncomeSource}
              onSelectDepositIncomePreset={handleSelectDepositIncomePreset}
              onChangeDepositIncomeSource={(val) => {
                setDepositIncomeSource(val);
                setError('');
              }}
              depositIncomeTotal={depositIncomeTotal}
              onChangeDepositIncomeTotal={(val) => {
                setDepositIncomeTotal(val);
                setError('');
              }}
              depositLinkedIncomeId={depositLinkedIncomeId}
              onChangeDepositLinkedIncomeId={handleChangeDepositLinkedIncomeId}
              eligibleIncomes={eligibleIncomes}
              depositNumericAmount={numericAmount}
              depositCurrency={currency}
              linkedIncome={linkedIncome}
              hasLinkedBudgetDeduction={hasLinkedBudgetDeduction}
              alsoDeductFromBudget={alsoDeductFromBudget}
              onChangeAlsoDeductFromBudget={(checked) => {
                setAlsoDeductFromBudget(checked);
                setError('');
              }}
              budgetTotal={activeBudgetTotal}
              budgetRemaining={activeBudgetRemaining}
              hasActiveBudget={Boolean(budgetBreakdown?.hasBudget)}
              deductAmountInDisplay={deductAmountInDisplay}
              exceedsTotalBudget={exceedsTotalBudget}
              isNewSavingsWithdrawal={isNewSavingsWithdrawal}
              alsoRecordExpense={alsoRecordExpense}
              onChangeAlsoRecordExpense={setAlsoRecordExpense}
              spendingCategories={spendingCategories}
              effectiveWithdrawalCategory={effectiveWithdrawalCategory}
              onChangeWithdrawalCategory={setWithdrawalExpenseCategory}
              customCategories={customCategories}
              savingsPotsEnabled={savingsPotsEnabled}
              incomeEnabled={incomeEnabled}
              isExistingOrPreset={Boolean(
                editingExpense || presetDraft?.savings_goal_id
              )}
            />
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
    </ModalShell>
  );
}
