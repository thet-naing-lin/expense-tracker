import { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { CURRENCY_LIST } from '../lib/constants.js';
import { convertAmount, formatMoney } from '../lib/currency.js';
import {
  addDaysToLocalDate,
  getTodayLocalDate,
  sumBudgetEntriesInPeriod,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { ModalShell } from './ModalShell.jsx';
import { CustomDatePicker } from './CustomDatePicker.jsx';
import { CustomSelect } from './CustomSelect.jsx';
import { BudgetCycleSection } from './budget/BudgetCycleSection.jsx';
import { BudgetEntriesList } from './budget/BudgetEntriesList.jsx';
import {
  buildBudgetConfig,
  buildClearBudgetPayload,
  buildDeleteBudgetEntryPayload,
  buildMonthlyBudgetFormState,
  buildSubmitBudgetPayload,
  computeBudgetModalPreview,
} from './budget/budgetModalForm.js';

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
  advancedBudgetEnabled = true,
  onClose,
  onSave,
  onRequestEndCycle,
  saving,
}) {
  const { t, tCurrency } = useI18n();
  const today = getTodayLocalDate();

  const initProps = {
    initialMode,
    initialPresetDate,
    initialWeekRange,
    initialEntryId,
    budgetConfig,
    budgetEntries,
    budgetBreakdown,
    displayCurrency,
  };
  const initialForm = buildMonthlyBudgetFormState(initProps);

  const [periodType, setPeriodType] = useState(initialForm.periodType);
  const [startDate, setStartDate] = useState(initialForm.startDate);
  const [endDate, setEndDate] = useState(initialForm.endDate);
  const [mode, setMode] = useState(initialForm.mode);
  const [editingEntryId, setEditingEntryId] = useState(
    initialForm.editingEntryId
  );
  const [amount, setAmount] = useState(initialForm.amount);
  const [amountDirty, setAmountDirty] = useState(initialForm.amountDirty);
  const [currency, setCurrency] = useState(initialForm.currency);
  const [entryDate, setEntryDate] = useState(initialForm.entryDate);
  const [note, setNote] = useState(initialForm.note);
  const [error, setError] = useState('');

  const wasOpenRef = useRef(Boolean(isOpen));
  const latestInitPropsRef = useRef(initProps);
  latestInitPropsRef.current = initProps;

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const next = buildMonthlyBudgetFormState(latestInitPropsRef.current);
    setError('');
    setEditingEntryId(next.editingEntryId);
    setPeriodType(next.periodType);
    setStartDate(next.startDate);
    setEndDate(next.endDate);
    setMode(next.mode);
    setAmount(next.amount);
    setCurrency(next.currency);
    setEntryDate(next.entryDate);
    setNote(next.note);
    setAmountDirty(next.amountDirty);
  }, [isOpen]);

  if (!isOpen) return null;

  const preview = computeBudgetModalPreview({
    periodType,
    startDate,
    endDate,
    budgetConfig,
    budgetEntries,
    today,
  });
  const {
    activeCycleId,
    activeStartedAt,
    previewPeriod,
    entriesInPreviewPeriod,
    entriesOutsidePeriod,
  } = preview;

  const numericAmount = amount.trim() === '' ? 0 : Number(amount);
  const showPreview =
    Number.isFinite(numericAmount) &&
    numericAmount > 0 &&
    currency !== displayCurrency;

  function buildNextConfig() {
    return buildBudgetConfig({
      periodType,
      startDate,
      endDate,
      activeCycleId,
      activeStartedAt,
      budgetConfig,
    });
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
    try {
      await onSave(
        buildClearBudgetPayload({
          nextConfig: buildNextConfig(),
          entriesOutsidePeriod,
          currency,
        })
      );
    } catch (err) {
      setError(err?.message || t('errClearBudget'));
    }
  }

  async function handleDeleteSingleEntry(entryId) {
    setError('');
    const payload = buildDeleteBudgetEntryPayload({
      entryId,
      budgetEntries,
      nextConfig: buildNextConfig(),
      previewPeriod,
      displayCurrency,
      exchangeRates,
      activeCycleId,
      activeStartedAt,
    });
    if (editingEntryId === entryId) {
      setEditingEntryId(null);
      setAmount('');
      setNote('');
    }
    try {
      await onSave(payload);
    } catch (err) {
      setError(err?.message || t('errDeleteBudgetEntry'));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const result = buildSubmitBudgetPayload({
      mode,
      periodType,
      startDate,
      endDate,
      numericAmount,
      amountDirty,
      currency,
      entryDate,
      note,
      today,
      editingEntryId,
      initialEntryId,
      budgetConfig,
      budgetEntries,
      budgetBreakdown,
      displayCurrency,
      exchangeRates,
      preview,
    });

    if (result.errorKey) {
      setError(t(result.errorKey));
      return;
    }

    try {
      await onSave(result.payload);
      if (result.clearEditing) {
        setEditingEntryId(null);
        setAmount('');
        setNote('');
      }
    } catch (err) {
      setError(err?.message || t(result.errorFallbackKey));
    }
  }

  return (
    <ModalShell
      isOpen={isOpen}
      labelledBy="monthly-budget-modal-title"
      onClose={onClose}
      disableBackdropClose={saving}
    >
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
          aria-label={t('closeModalAria')}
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
        {(advancedBudgetEnabled || periodType !== 'monthly') && (
          <BudgetCycleSection
            periodType={periodType}
            startDate={startDate}
            endDate={endDate}
            previewPeriod={previewPeriod}
            hasBudget={Boolean(budgetBreakdown?.hasBudget)}
            saving={saving}
            onSelectPeriod={handleSelectPeriod}
            onStartDateChange={setStartDate}
            onEndDateChange={setEndDate}
            onEndCycleClick={
              onRequestEndCycle
                ? () => {
                    onClose();
                    onRequestEndCycle();
                  }
                : null
            }
          />
        )}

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
              min={
                mode === 'add' &&
                editingEntryId &&
                String(editingEntryId).startsWith('budget-sav-')
                  ? undefined
                  : '0'
              }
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

        <BudgetEntriesList
          entries={entriesInPreviewPeriod}
          editingEntryId={editingEntryId}
          saving={saving}
          onStartEdit={handleStartEditEntry}
          onDeleteEntry={handleDeleteSingleEntry}
        />

        <div className="flex flex-wrap gap-2.5 pt-2 sm:flex-nowrap">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="h-11 min-w-[96px] flex-1 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {t('cancel')}
          </button>
          {(entriesInPreviewPeriod.length > 0 || budgetBreakdown?.hasBudget) && (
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
    </ModalShell>
  );
}
