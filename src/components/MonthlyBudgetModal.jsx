import { useEffect, useState } from 'react';
import { Flag, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { CURRENCY_LIST } from '../lib/constants.js';
import { convertAmount, formatMoney } from '../lib/currency.js';
import {
  addDaysToLocalDate,
  filterBudgetEntriesForCycle,
  formatExpenseDate,
  getTodayLocalDate,
  resolveActiveBudgetPeriod,
  sumBudgetEntriesInPeriod,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { useScrollLock } from '../lib/useScrollLock.js';
import { CustomDatePicker } from './CustomDatePicker.jsx';
import { CustomSelect } from './CustomSelect.jsx';

const PERIOD_OPTIONS = [
  { value: 'monthly', labelKey: 'periodMonthly' },
  { value: 'weekly', labelKey: 'periodWeekly' },
  { value: 'ongoing', labelKey: 'periodOngoing' },
  { value: 'custom', labelKey: 'periodCustom' },
];

export function MonthlyBudgetModal({
  isOpen,
  initialMode = 'set',
  initialPresetDate = null,
  initialWeekRange = null,
  initialEntryId = null,
  budgetConfig,
  budgetEntries = [],
  budgetBreakdown,
  displayCurrency,
  exchangeRates,
  onClose,
  onSave,
  onRequestEndCycle,
  saving,
}) {
  const { t, tCurrency, locale } = useI18n();
  useScrollLock(isOpen);
  const today = getTodayLocalDate();

  const [periodType, setPeriodType] = useState('monthly');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(addDaysToLocalDate(today, 13));
  const [mode, setMode] = useState('set');
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [amount, setAmount] = useState('');
  const [amountDirty, setAmountDirty] = useState(false);
  const [currency, setCurrency] = useState(displayCurrency || 'USD');
  const [entryDate, setEntryDate] = useState(today);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setEditingEntryId(null);
    const rawType = budgetConfig?.period_type || 'monthly';
    const currentType = rawType === 'biweekly' ? 'custom' : rawType;
    const currentStart =
      budgetConfig?.start_date ||
      resolveActiveBudgetPeriod({ period_type: currentType }, today).startDate;
    const currentEnd =
      budgetConfig?.end_date || addDaysToLocalDate(currentStart, 13);

    setPeriodType(currentType);
    setStartDate(currentStart);
    setEndDate(currentEnd);

    const activeEntries = budgetBreakdown?.entriesInPeriod || [];
    const directEntryToEdit = initialEntryId
      ? activeEntries.find((e) => e.id === initialEntryId) ||
        (Array.isArray(budgetEntries)
          ? budgetEntries.find((e) => e.id === initialEntryId)
          : null)
      : null;
    const weekEntries =
      initialWeekRange?.startDate && initialWeekRange?.endDate
        ? activeEntries.filter(
            (e) =>
              e.entry_date >= initialWeekRange.startDate &&
              e.entry_date <= initialWeekRange.endDate
          )
        : [];
    const weekEntryToEdit =
      directEntryToEdit ||
      (weekEntries.length > 0 ? weekEntries[weekEntries.length - 1] : null);

    if (weekEntryToEdit) {
      setMode('add');
      setEditingEntryId(weekEntryToEdit.id);
      setAmount(String(weekEntryToEdit.amount));
      setCurrency(weekEntryToEdit.currency || displayCurrency || 'USD');
      setEntryDate(weekEntryToEdit.entry_date || today);
      setNote(weekEntryToEdit.note || '');
      setAmountDirty(true);
    } else {
      const nextMode =
        initialMode === 'add' && activeEntries.length > 0 ? 'add' : 'set';
      setMode(nextMode);
      setEntryDate(initialPresetDate || today);
      setNote('');
      setAmountDirty(false);

      if (nextMode === 'add') {
        setAmount('');
        setCurrency(activeEntries[0]?.currency || displayCurrency || 'USD');
      } else if (activeEntries.length === 1) {
        setAmount(String(activeEntries[0].amount));
        setCurrency(activeEntries[0].currency || displayCurrency || 'USD');
      } else if (activeEntries.length > 1) {
        setAmount(
          String(Number((budgetBreakdown?.totalBudget || 0).toFixed(2)))
        );
        setCurrency(displayCurrency || 'USD');
      } else {
        setAmount('');
        setCurrency(displayCurrency || 'USD');
      }
    }
  }, [
    isOpen,
    initialMode,
    initialPresetDate,
    initialWeekRange,
    initialEntryId,
    budgetConfig,
    budgetEntries,
    budgetBreakdown,
    displayCurrency,
    today,
  ]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  const isSameConfiguredCycle =
    periodType === (budgetConfig?.period_type || 'monthly') &&
    (periodType === 'monthly' || startDate === budgetConfig?.start_date);
  const activeCycleId = isSameConfiguredCycle
    ? budgetConfig?.cycle_id || null
    : null;
  const activeStartedAt = isSameConfiguredCycle
    ? budgetConfig?.started_at || null
    : null;

  const entryDates = (Array.isArray(budgetEntries) ? budgetEntries : [])
    .filter((e) => !e?.cycle_id || (activeCycleId && e.cycle_id === activeCycleId))
    .map((e) => e?.entry_date)
    .filter(Boolean);

  const previewPeriod = resolveActiveBudgetPeriod(
    {
      period_type: periodType,
      start_date: startDate,
      end_date: endDate,
    },
    today,
    entryDates
  );

  const entriesInPreviewPeriod = filterBudgetEntriesForCycle(budgetEntries, {
    startDate: previewPeriod.startDate,
    endDate: previewPeriod.endDate,
    cycleId: activeCycleId,
    startedAt: activeStartedAt,
  });
  const previewIds = new Set(entriesInPreviewPeriod.map((e) => e.id));
  const entriesOutsidePeriod = budgetEntries.filter((e) => !previewIds.has(e.id));

  const numericAmount = amount.trim() === '' ? 0 : Number(amount);
  const showPreview =
    Number.isFinite(numericAmount) &&
    numericAmount > 0 &&
    currency !== displayCurrency;

  function buildNextConfig() {
    const base =
      periodType === 'monthly'
        ? { period_type: 'monthly', start_date: null, end_date: null }
        : periodType === 'custom'
          ? {
              period_type: 'custom',
              start_date: startDate,
              end_date: endDate,
            }
          : { period_type: periodType, start_date: startDate, end_date: null };
    if (activeCycleId) {
      base.cycle_id = activeCycleId;
    }
    if (activeStartedAt) {
      base.started_at = activeStartedAt;
    }
    if (Array.isArray(budgetConfig?.history) && budgetConfig.history.length > 0) {
      base.history = budgetConfig.history;
    }
    return base;
  }

  function handleSelectPeriod(nextType) {
    setPeriodType(nextType);
    if (nextType !== 'monthly' && !budgetConfig?.start_date) {
      const hasEarlierEntryThisMonth = budgetEntries.some(
        (e) =>
          e.entry_date &&
          e.entry_date.startsWith(today.slice(0, 7)) &&
          e.entry_date <= today
      );
      const nextStart = hasEarlierEntryThisMonth ? startDate : today;
      setStartDate(nextStart);
      if (nextType === 'custom') {
        setEndDate(addDaysToLocalDate(nextStart, 13));
      }
    }
  }

  function handleSwitchMode(nextMode) {
    setMode(nextMode);
    setEditingEntryId(null);
    setError('');
    setAmountDirty(false);
    if (nextMode === 'add') {
      setAmount('');
      setNote('');
      setEntryDate(initialPresetDate || today);
    } else if (entriesInPreviewPeriod.length === 1) {
      setAmount(String(entriesInPreviewPeriod[0].amount));
      setCurrency(entriesInPreviewPeriod[0].currency);
    } else if (entriesInPreviewPeriod.length > 1) {
      const sum = sumBudgetEntriesInPeriod(
        entriesInPreviewPeriod,
        previewPeriod.startDate,
        previewPeriod.endDate,
        displayCurrency,
        exchangeRates,
        { cycleId: activeCycleId, startedAt: activeStartedAt }
      );
      setAmount(String(Number(sum.toFixed(2))));
      setCurrency(displayCurrency);
    } else {
      setAmount('');
    }
  }

  function handleStartEditEntry(entry) {
    setError('');
    setMode('add');
    setEditingEntryId(entry.id);
    setAmount(String(entry.amount));
    setCurrency(entry.currency || displayCurrency || 'USD');
    setEntryDate(entry.entry_date || today);
    setNote(entry.note || '');
    setAmountDirty(true);
  }

  async function handleClearPeriod() {
    setError('');
    const nextConfig = buildNextConfig();
    try {
      await onSave({
        spending_budget_config: nextConfig,
        spending_budget_entries: entriesOutsidePeriod,
        monthly_spending_budget: 0,
        monthly_spending_budget_currency: currency,
        actionType: 'clear',
      });
    } catch (err) {
      setError(err?.message || 'Failed to clear budget.');
    }
  }

  function getMaterializedBaseEntries() {
    if (budgetEntries.length > 0) return budgetEntries;
    const legacyEntries = budgetBreakdown?.entriesInPeriod || [];
    return legacyEntries.map((e, idx) => ({
      ...e,
      id:
        e.id === 'legacy-budget'
          ? `budget-${Date.now()}-${idx}`
          : e.id || `budget-${Date.now()}-${idx}`,
    }));
  }

  async function handleDeleteSingleEntry(entryId) {
    setError('');
    const nextEntries = budgetEntries.filter((e) => e.id !== entryId);
    const nextTotal = sumBudgetEntriesInPeriod(
      nextEntries,
      previewPeriod.startDate,
      previewPeriod.endDate,
      displayCurrency,
      exchangeRates,
      { cycleId: activeCycleId, startedAt: activeStartedAt }
    );
    if (editingEntryId === entryId) {
      setEditingEntryId(null);
      setAmount('');
      setNote('');
    }
    try {
      await onSave({
        spending_budget_config: buildNextConfig(),
        spending_budget_entries: nextEntries,
        monthly_spending_budget: Number(nextTotal.toFixed(4)),
        monthly_spending_budget_currency: displayCurrency,
        actionType: 'deleteEntry',
        keepOpen: true,
      });
    } catch (err) {
      setError(err?.message || 'Failed to delete budget entry.');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (periodType === 'custom' && endDate < startDate) {
      setError(t('customEndBeforeStartError'));
      return;
    }

    const nextConfig = buildNextConfig();

    if (mode === 'add') {
      if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        setError(t('topUpAmountError'));
        return;
      }

      const isEditing = Boolean(editingEntryId);
      const baseEntries = getMaterializedBaseEntries();
      const updatedEntry = {
        id: editingEntryId || `budget-${Date.now()}`,
        amount: Number(numericAmount.toFixed(4)),
        currency,
        entry_date: entryDate || today,
        note: note.trim().slice(0, 200),
        created_at: new Date().toISOString(),
        ...(activeCycleId ? { cycle_id: activeCycleId } : {}),
      };
      const nextEntries = isEditing
        ? baseEntries.map((item) =>
            item.id === editingEntryId ? { ...item, ...updatedEntry } : item
          )
        : [...baseEntries, updatedEntry];
      const nextTotalInDisplay = sumBudgetEntriesInPeriod(
        nextEntries,
        previewPeriod.startDate,
        previewPeriod.endDate,
        displayCurrency,
        exchangeRates,
        { cycleId: activeCycleId, startedAt: activeStartedAt }
      );

      try {
        await onSave({
          spending_budget_config: nextConfig,
          spending_budget_entries: nextEntries,
          monthly_spending_budget: Number(nextTotalInDisplay.toFixed(4)),
          monthly_spending_budget_currency: displayCurrency,
          actionType: isEditing ? 'updateEntry' : 'add',
          keepOpen: isEditing && !initialEntryId,
        });
        if (isEditing) {
          setEditingEntryId(null);
          setAmount('');
          setNote('');
        }
      } catch (err) {
        setError(err?.message || 'Failed to save budget entry.');
      }
      return;
    }

    // Set Total mode
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setError(t('monthlyBudgetInvalidError'));
      return;
    }

    // If multiple entries already exist and the user didn't touch the amount (only changed cycle), preserve entries
    if (entriesInPreviewPeriod.length > 1 && !amountDirty) {
      const nextTotalInDisplay = sumBudgetEntriesInPeriod(
        entriesInPreviewPeriod,
        previewPeriod.startDate,
        previewPeriod.endDate,
        displayCurrency,
        exchangeRates,
        { cycleId: activeCycleId, startedAt: activeStartedAt }
      );
      try {
        await onSave({
          spending_budget_config: nextConfig,
          spending_budget_entries: budgetEntries,
          monthly_spending_budget: Number(nextTotalInDisplay.toFixed(4)),
          monthly_spending_budget_currency: displayCurrency,
          actionType: 'set',
        });
      } catch (err) {
        setError(err?.message || 'Failed to save budget.');
      }
      return;
    }

    const nextEntries =
      numericAmount === 0
        ? entriesOutsidePeriod
        : [
            ...entriesOutsidePeriod,
            {
              id: `budget-${Date.now()}`,
              amount: Number(numericAmount.toFixed(4)),
              currency,
              entry_date: previewPeriod.startDate,
              note: note.trim().slice(0, 200),
              created_at: new Date().toISOString(),
              ...(activeCycleId ? { cycle_id: activeCycleId } : {}),
            },
          ];

    try {
      await onSave({
        spending_budget_config: nextConfig,
        spending_budget_entries: nextEntries,
        monthly_spending_budget: Number(numericAmount.toFixed(4)),
        monthly_spending_budget_currency: currency,
        actionType: numericAmount > 0 ? 'set' : 'clear',
      });
    } catch (err) {
      setError(err?.message || 'Failed to save budget.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overscroll-none bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4 dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="monthly-budget-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-lg sm:rounded-2xl sm:p-6 sm:pb-6 dark:border dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-1 flex items-center justify-between">
          <h2
            id="monthly-budget-modal-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {t('monthlySpendingBudgetTitle')}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close monthly budget modal"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          {t('monthlyBudgetSubtitle')}
        </p>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Cycle Selector */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {t('budgetPeriodLabel')}
            </span>
            <div
              role="radiogroup"
              aria-label={t('budgetPeriodLabel')}
              className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 sm:grid-cols-4 dark:bg-slate-800"
            >
              {PERIOD_OPTIONS.map((opt) => {
                const active = periodType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => handleSelectPeriod(opt.value)}
                    className={`h-9 rounded-lg text-xs font-semibold transition sm:h-8 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {t(opt.labelKey)}
                  </button>
                );
              })}
            </div>

            {periodType !== 'monthly' && (
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="budget-cycle-start"
                    className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    {t('cycleStartDateLabel')}
                  </label>
                  <CustomDatePicker
                    id="budget-cycle-start"
                    ariaLabel={t('cycleStartDateLabel')}
                    value={startDate}
                    onChange={setStartDate}
                    align="left"
                  />
                </div>
                {periodType === 'custom' && (
                  <div>
                    <label
                      htmlFor="budget-cycle-end"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                    >
                      {t('cycleEndDateLabel')}
                    </label>
                    <CustomDatePicker
                      id="budget-cycle-end"
                      ariaLabel={t('cycleEndDateLabel')}
                      value={endDate}
                      onChange={setEndDate}
                      align="right"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {periodType === 'ongoing'
                  ? t('ongoingCycleHint', {
                      start: formatExpenseDate(previewPeriod.startDate, locale),
                      days: previewPeriod.totalDays,
                    })
                  : t('activeCycleRange', {
                      start: formatExpenseDate(previewPeriod.startDate, locale),
                      end: formatExpenseDate(previewPeriod.endDate, locale),
                      days: previewPeriod.totalDays,
                    })}
              </p>
              {onRequestEndCycle && budgetBreakdown?.hasBudget && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    onClose();
                    onRequestEndCycle();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/50"
                >
                  <Flag className="h-3 w-3" aria-hidden="true" />
                  <span>{t('endCycleAndStartNewBtn')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Update Mode: Set Total vs Add Top-Up */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {t('budgetActionModeLabel')}
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                aria-pressed={mode === 'set'}
                onClick={() => handleSwitchMode('set')}
                className={`h-9 rounded-lg text-xs font-semibold transition sm:h-8 ${
                  mode === 'set'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t('budgetModeSet')}
              </button>
              <button
                type="button"
                aria-pressed={mode === 'add'}
                onClick={() => handleSwitchMode('add')}
                className={`inline-flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-semibold transition sm:h-8 ${
                  mode === 'add'
                    ? 'bg-emerald-600 text-white shadow-xs dark:bg-emerald-500 dark:text-slate-950'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('budgetModeAdd')}</span>
              </button>
            </div>
          </div>

          {/* Amount & Currency */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="monthly-budget-amount"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {mode === 'add'
                  ? t('topUpAmountLabel')
                  : t('plannedBudgetLabel')}
              </label>
              <input
                id="monthly-budget-amount"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                autoFocus
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setAmountDirty(true);
                }}
                placeholder={
                  mode === 'add'
                    ? t('topUpAmountPlaceholder')
                    : t('plannedBudgetPlaceholder')
                }
                className="tabular-nums h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="monthly-budget-currency"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {t('currencyLabel')}
              </label>
              <CustomSelect
                id="monthly-budget-currency"
                value={currency}
                onChange={(val) => {
                  setCurrency(val);
                  setAmountDirty(true);
                }}
                variant="field"
                size="lg"
                align="right"
                minMenuWidth={184}
                className="w-full"
                options={CURRENCY_LIST.map((item) => ({
                  value: item.code,
                  triggerLabel: item.code,
                  label: item.code,
                  description: tCurrency(item.code, item.name),
                }))}
              />
            </div>
          </div>

          {mode === 'add' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="budget-entry-date"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
                >
                  {t('budgetEntryDateLabel')}
                </label>
                <CustomDatePicker
                  id="budget-entry-date"
                  ariaLabel={t('budgetEntryDateLabel')}
                  value={entryDate}
                  onChange={setEntryDate}
                  align="left"
                />
              </div>

              <div>
                <label
                  htmlFor="budget-entry-note"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
                >
                  {t('budgetNoteLabel')}
                </label>
                <input
                  id="budget-entry-note"
                  type="text"
                  maxLength={200}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('budgetNotePlaceholder')}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
                />
              </div>
            </div>
          )}

          {showPreview && (
            <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
              ≈{' '}
              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                {formatMoney(
                  convertAmount(
                    numericAmount,
                    currency,
                    displayCurrency,
                    exchangeRates
                  ),
                  displayCurrency
                )}
              </strong>{' '}
              {t('inCurrencyText', { currency: displayCurrency })}
            </p>
          )}

          {/* Recorded Budget Entries in Active Cycle */}
          {entriesInPreviewPeriod.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('recordedBudgetEntriesTitle', {
                  count: entriesInPreviewPeriod.length,
                })}
              </p>
              <div className="max-h-32 space-y-1.5 overflow-y-auto overscroll-contain">
                {entriesInPreviewPeriod.map((entry) => {
                  const isEditingThis = editingEntryId === entry.id;
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs shadow-2xs ${
                        isEditingThis
                          ? 'bg-emerald-50 ring-1 ring-emerald-400 dark:bg-emerald-950/50 dark:ring-emerald-600'
                          : 'bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <span className="shrink-0 font-semibold text-slate-700 dark:text-slate-200">
                          {formatExpenseDate(entry.entry_date, locale)}
                        </span>
                        {entry.note && (
                          <span className="truncate text-slate-500 dark:text-slate-400">
                            • {entry.note}
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="tabular-nums mr-1 font-bold text-emerald-700 dark:text-emerald-400">
                          +{formatMoney(entry.amount, entry.currency, {
                            preserveDecimals: true,
                          })}
                        </span>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleStartEditEntry(entry)}
                          aria-label={t('editDayBudgetLabel', {
                            date: entry.note || entry.entry_date,
                          })}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 sm:h-7 sm:w-7 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleDeleteSingleEntry(entry.id)}
                          aria-label={t('deleteBudgetEntryLabel', {
                            note: entry.note || entry.entry_date,
                          })}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 sm:h-7 sm:w-7 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2.5 pt-2 sm:flex-nowrap">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-11 min-w-[96px] flex-1 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {t('cancel')}
            </button>
            {(entriesInPreviewPeriod.length > 0 ||
              budgetBreakdown?.hasBudget) && (
              <button
                type="button"
                disabled={saving}
                onClick={handleClearPeriod}
                className="h-11 whitespace-nowrap rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-900/50"
              >
                {t('clearMonthlyBudgetBtn')}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex h-11 min-w-[140px] flex-[1.4] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-900 px-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              {saving && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              <span>
                {editingEntryId
                  ? t('saveEntryBtn')
                  : mode === 'add'
                    ? t('addTopUpBtn')
                    : t('saveMonthlyBudgetBtn')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
