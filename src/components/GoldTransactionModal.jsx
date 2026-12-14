import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Loader2, X } from 'lucide-react';
import { CURRENCY_LIST } from '../lib/constants.js';
import { formatMoney } from '../lib/currency.js';
import { getTodayLocalDate } from '../lib/expenses.js';
import {
  DEFAULT_GOLD_PURITY,
  formatGoldWeight,
  GOLD_BUY_FUNDING_SOURCES,
  GOLD_PURITY_PRESETS,
  GOLD_SELL_DESTINATIONS,
  gramsToYway,
  kyatPaeYwayToYway,
  YWAY_PER_KYAT,
  ywayToGrams,
  ywayToKyatPaeYway,
} from '../lib/gold.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { CustomDatePicker } from './CustomDatePicker.jsx';
import { CustomSelect } from './CustomSelect.jsx';
import { ModalShell } from './ModalShell.jsx';

const CUSTOM_PURITY_SENTINEL = '__CUSTOM__';

export function GoldTransactionModal({
  isOpen,
  initialTxType = 'buy',
  editingTx = null,
  savingsGoals = [],
  goldPortfolio = null,
  goldSettings = null,
  displayCurrency = 'MMK',
  onClose,
  onSubmit,
  saving = false,
}) {
  const { t, tCurrency } = useI18n();

  const [txType, setTxType] = useState('buy');
  const [useGramsInput, setUseGramsInput] = useState(false);
  const [kyat, setKyat] = useState('');
  const [pae, setPae] = useState('');
  const [yway, setYway] = useState('');
  const [grams, setGrams] = useState('');

  const [puritySelect, setPuritySelect] = useState(DEFAULT_GOLD_PURITY);
  const [customPurity, setCustomPurity] = useState('');

  const [currency, setCurrency] = useState('MMK');
  const [pricePerKyat, setPricePerKyat] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [makingFee, setMakingFee] = useState('');

  const [fundingSource, setFundingSource] = useState('monthly_savings');
  const [savingsGoalId, setSavingsGoalId] = useState('');
  const [txDate, setTxDate] = useState(getTodayLocalDate());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const purityChoices = useMemo(() => {
    const known = goldPortfolio?.knownPurities || GOLD_PURITY_PRESETS;
    return Array.from(new Set([...GOLD_PURITY_PRESETS, ...known]));
  }, [goldPortfolio]);

  const editingTxKey = editingTx?.id ?? (editingTx ? '__EDITING__' : null);
  const lastInitRef = useRef(null);
  const latestInitPropsRef = useRef({
    editingTx,
    initialTxType,
    purityChoices,
    goldPortfolio,
    goldSettings,
    displayCurrency,
    savingsGoals,
  });
  latestInitPropsRef.current = {
    editingTx,
    initialTxType,
    purityChoices,
    goldPortfolio,
    goldSettings,
    displayCurrency,
    savingsGoals,
  };

  useEffect(() => {
    if (!isOpen) {
      lastInitRef.current = null;
      return;
    }
    const prev = lastInitRef.current;
    if (
      prev &&
      prev.editingTxKey === editingTxKey &&
      prev.initialTxType === initialTxType
    ) {
      return;
    }
    lastInitRef.current = { editingTxKey, initialTxType };

    const {
      editingTx: currentEditingTx,
      initialTxType: currentInitialTxType,
      purityChoices: currentPurityChoices,
      goldPortfolio: currentPortfolio,
      goldSettings: currentGoldSettings,
      displayCurrency: currentDisplayCurrency,
      savingsGoals: currentSavingsGoals,
    } = latestInitPropsRef.current;

    setError('');
    setUseGramsInput(false);

    if (currentEditingTx) {
      const nextType = currentEditingTx.tx_type === 'sell' ? 'sell' : 'buy';
      setTxType(nextType);
      const parts = ywayToKyatPaeYway(currentEditingTx.weight_yway);
      setKyat(parts.kyat > 0 ? String(parts.kyat) : '');
      setPae(parts.pae > 0 ? String(parts.pae) : '');
      setYway(parts.yway > 0 ? String(parts.yway) : '');
      setGrams(
        currentEditingTx.weight_yway > 0
          ? String(Number(ywayToGrams(currentEditingTx.weight_yway).toFixed(3)))
          : ''
      );

      const editPurity = currentEditingTx.purity || DEFAULT_GOLD_PURITY;
      if (currentPurityChoices.includes(editPurity)) {
        setPuritySelect(editPurity);
        setCustomPurity('');
      } else {
        setPuritySelect(CUSTOM_PURITY_SENTINEL);
        setCustomPurity(editPurity);
      }

      setCurrency(currentEditingTx.currency || 'MMK');
      const amt = Number(currentEditingTx.total_amount || 0);
      setTotalAmount(amt > 0 ? String(amt) : '0');
      const kyatsCount = Number(currentEditingTx.weight_yway || 0) / YWAY_PER_KYAT;
      setPricePerKyat(
        kyatsCount > 0 && amt > 0 ? String(Math.round(amt / kyatsCount)) : ''
      );
      setMakingFee(
        Number(currentEditingTx.making_fee || 0) > 0
          ? String(currentEditingTx.making_fee)
          : ''
      );
      setFundingSource(
        currentEditingTx.funding_source ||
          (nextType === 'sell' ? 'gold_only' : 'monthly_savings')
      );
      setSavingsGoalId(currentEditingTx.savings_goal_id || '');
      setTxDate(currentEditingTx.tx_date || getTodayLocalDate());
      setNote(currentEditingTx.note || '');
    } else {
      const nextType = currentInitialTxType === 'sell' ? 'sell' : 'buy';
      setTxType(nextType);
      setKyat('');
      setPae('');
      setYway('');
      setGrams('');

      const defaultPurity =
        nextType === 'sell'
          ? currentPortfolio?.purities?.find((p) => p.weightYway > 0)?.purity ||
            DEFAULT_GOLD_PURITY
          : DEFAULT_GOLD_PURITY;
      setPuritySelect(defaultPurity);
      setCustomPurity('');

      const presetPrice =
        currentGoldSettings?.prices_by_purity?.[defaultPurity];
      setCurrency(
        presetPrice?.currency || currentDisplayCurrency || 'MMK'
      );
      setPricePerKyat(
        presetPrice?.price_per_kyat > 0 ? String(presetPrice.price_per_kyat) : ''
      );
      setTotalAmount('');
      setMakingFee('');
      setFundingSource(nextType === 'sell' ? 'gold_only' : 'monthly_savings');
      setSavingsGoalId(currentSavingsGoals[0]?.id || '');
      setTxDate(getTodayLocalDate());
      setNote('');
    }
  }, [isOpen, editingTxKey, initialTxType]);

  const effectiveWeightYway = useMemo(() => {
    if (useGramsInput) {
      return gramsToYway(grams);
    }
    return kyatPaeYwayToYway({ kyat, pae, yway });
  }, [useGramsInput, grams, kyat, pae, yway]);

  const effectivePurity =
    puritySelect === CUSTOM_PURITY_SENTINEL
      ? customPurity.trim()
      : puritySelect;

  const heldPurityYway = useMemo(() => {
    if (!effectivePurity || !goldPortfolio?.purities) return 0;
    const match = goldPortfolio.purities.find(
      (p) => p.purity === effectivePurity
    );
    let held = match ? match.weightYway : 0;
    if (
      editingTx &&
      editingTx.tx_type === 'sell' &&
      editingTx.purity === effectivePurity
    ) {
      held += Number(editingTx.weight_yway || 0);
    }
    return held;
  }, [effectivePurity, goldPortfolio, editingTx]);

  if (!isOpen) return null;

  const weightLabels = {
    kyat: t('goldKyatUnit'),
    pae: t('goldPaeUnit'),
    yway: t('goldYwayUnit'),
  };

  function recalculateAmountFromPrice(nextWeightYway, nextPriceStr) {
    const price = Number(nextPriceStr);
    if (nextWeightYway > 0 && Number.isFinite(price) && price > 0) {
      const calc = (nextWeightYway / YWAY_PER_KYAT) * price;
      setTotalAmount(String(Math.round(calc)));
    }
  }

  function handleKyatPaeYwayChange(field, value) {
    const nextK = field === 'kyat' ? value : kyat;
    const nextP = field === 'pae' ? value : pae;
    const nextY = field === 'yway' ? value : yway;
    if (field === 'kyat') setKyat(value);
    if (field === 'pae') setPae(value);
    if (field === 'yway') setYway(value);
    const nextTotalYway = kyatPaeYwayToYway({
      kyat: nextK,
      pae: nextP,
      yway: nextY,
    });
    if (pricePerKyat) {
      recalculateAmountFromPrice(nextTotalYway, pricePerKyat);
    }
  }

  function handleGramsChange(value) {
    setGrams(value);
    const nextTotalYway = gramsToYway(value);
    if (pricePerKyat) {
      recalculateAmountFromPrice(nextTotalYway, pricePerKyat);
    }
  }

  function handleToggleWeightMode() {
    if (useGramsInput) {
      const total = gramsToYway(grams);
      const parts = ywayToKyatPaeYway(total);
      setKyat(parts.kyat > 0 ? String(parts.kyat) : '');
      setPae(parts.pae > 0 ? String(parts.pae) : '');
      setYway(parts.yway > 0 ? String(parts.yway) : '');
      setUseGramsInput(false);
    } else {
      const total = kyatPaeYwayToYway({ kyat, pae, yway });
      setGrams(total > 0 ? String(Number(ywayToGrams(total).toFixed(3))) : '');
      setUseGramsInput(true);
    }
  }

  function handlePricePerKyatChange(val) {
    setPricePerKyat(val);
    const price = Number(val);
    if (effectiveWeightYway > 0 && Number.isFinite(price) && price >= 0) {
      if (val === '') {
        return;
      }
      setTotalAmount(
        String(Math.round((effectiveWeightYway / YWAY_PER_KYAT) * price))
      );
    }
  }

  function handleTotalAmountChange(val) {
    setTotalAmount(val);
    const amt = Number(val);
    const kyatsCount = effectiveWeightYway / YWAY_PER_KYAT;
    if (kyatsCount > 0 && Number.isFinite(amt) && amt >= 0 && val !== '') {
      setPricePerKyat(String(Math.round(amt / kyatsCount)));
    }
  }

  function handleSwitchTxType(nextType) {
    setTxType(nextType);
    if (nextType === 'sell') {
      if (!GOLD_SELL_DESTINATIONS.includes(fundingSource)) {
        setFundingSource('gold_only');
      }
    } else {
      if (!GOLD_BUY_FUNDING_SOURCES.includes(fundingSource)) {
        setFundingSource('monthly_savings');
      }
    }
  }

  const numericTotalAmount = Number(totalAmount || 0);
  const numericMakingFee = Number(makingFee || 0);
  const netCashFlow =
    txType === 'sell'
      ? Math.max(
          0,
          (Number.isFinite(numericTotalAmount) ? numericTotalAmount : 0) -
            (Number.isFinite(numericMakingFee) ? numericMakingFee : 0)
        )
      : (Number.isFinite(numericTotalAmount) ? numericTotalAmount : 0) +
        (Number.isFinite(numericMakingFee) ? numericMakingFee : 0);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!Number.isFinite(effectiveWeightYway) || effectiveWeightYway <= 0) {
      setError(t('goldWeightError'));
      return;
    }

    if (!effectivePurity) {
      setError(t('goldPurityError'));
      return;
    }

    if (
      txType === 'buy' &&
      fundingSource === 'transfer_pot' &&
      !savingsGoalId
    ) {
      setError(t('goldPotRequiredError'));
      return;
    }

    try {
      await onSubmit({
        tx_type: txType,
        weight_yway: effectiveWeightYway,
        purity: effectivePurity,
        total_amount: Number.isFinite(numericTotalAmount) && numericTotalAmount >= 0
          ? numericTotalAmount
          : 0,
        making_fee: Number.isFinite(numericMakingFee) && numericMakingFee >= 0
          ? numericMakingFee
          : 0,
        currency,
        funding_source: fundingSource,
        savings_goal_id:
          fundingSource === 'transfer_pot' || fundingSource === 'deposit_pot'
            ? savingsGoalId || null
            : null,
        tx_date: txDate,
        note: note.trim(),
      });
    } catch (err) {
      setError(err?.message || t('errSaveGoldTx'));
    }
  }

  const buySources = [
    {
      id: 'monthly_savings',
      title: t('goldSrcMonthlySavings'),
      hint: t('goldSrcMonthlySavingsHint'),
    },
    {
      id: 'extra_savings',
      title: t('goldSrcExtraSavings'),
      hint: t('goldSrcExtraSavingsHint'),
    },
    ...(savingsGoals.length > 0
      ? [
          {
            id: 'transfer_pot',
            title: t('goldSrcTransferPot'),
            hint: t('goldSrcTransferPotHint'),
          },
        ]
      : []),
    {
      id: 'gold_only',
      title: t('goldSrcGoldOnly'),
      hint: t('goldSrcGoldOnlyHint'),
    },
  ];

  const sellDestinations = [
    {
      id: 'gold_only',
      title: t('goldDestGoldOnly'),
      hint: t('goldDestGoldOnlyHint'),
    },
    {
      id: 'deposit_pot',
      title: t('goldDestDepositPot'),
      hint: t('goldDestDepositPotHint'),
    },
    {
      id: 'add_income',
      title: t('goldDestAddIncome'),
      hint: t('goldDestAddIncomeHint'),
    },
  ];

  const sourceList = txType === 'sell' ? sellDestinations : buySources;

  return (
    <ModalShell
      isOpen={isOpen}
      labelledBy="gold-tx-modal-title"
      onClose={onClose}
      disableBackdropClose={saving}
      maxWidthClass="sm:max-w-lg"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2
          id="gold-tx-modal-title"
          className="text-lg font-bold text-slate-900 dark:text-slate-100"
        >
          {editingTx
            ? t('goldEditTxTitle')
            : txType === 'sell'
              ? t('goldTxSellTitle')
              : t('goldTxBuyTitle')}
        </h2>
        <button
          type="button"
          disabled={saving}
          onClick={onClose}
          aria-label={t('closeModalAria')}
          className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => handleSwitchTxType('buy')}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
              txType === 'buy'
                ? 'bg-amber-600 text-white shadow-xs dark:bg-amber-500 dark:text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {t('goldBuyBtn')}
          </button>
          <button
            type="button"
            onClick={() => handleSwitchTxType('sell')}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
              txType === 'sell'
                ? 'bg-emerald-600 text-white shadow-xs dark:bg-emerald-500 dark:text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            {t('goldSellBtn')}
          </button>
        </div>

        {/* Weight Input */}
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3 dark:border-amber-900/40 dark:bg-amber-950/15">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('goldWeightLabel')}
            </span>
            <button
              type="button"
              onClick={handleToggleWeightMode}
              className="text-xs font-semibold text-amber-700 underline underline-offset-2 hover:text-amber-900 dark:text-amber-300"
            >
              {useGramsInput ? t('goldEnterInKyatPaeYway') : t('goldEnterInGrams')}
            </button>
          </div>

          {useGramsInput ? (
            <div>
              <label
                htmlFor="gold-grams-input"
                className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400"
              >
                {t('goldGramsInputLabel')}
              </label>
              <input
                id="gold-grams-input"
                type="number"
                step="any"
                min="0"
                inputMode="decimal"
                placeholder="16.606"
                value={grams}
                onChange={(e) => handleGramsChange(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus-visible:ring-amber-400/40"
              />
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label
                  htmlFor="gold-kyat-input"
                  className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400"
                >
                  {t('goldKyatUnit')}
                </label>
                <input
                  id="gold-kyat-input"
                  type="number"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  placeholder="0"
                  value={kyat}
                  onChange={(e) => handleKyatPaeYwayChange('kyat', e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 sm:px-3 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus-visible:ring-amber-400/40"
                />
              </div>
              <div>
                <label
                  htmlFor="gold-pae-input"
                  className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400"
                >
                  {t('goldPaeUnit')}
                </label>
                <input
                  id="gold-pae-input"
                  type="number"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  placeholder="0"
                  value={pae}
                  onChange={(e) => handleKyatPaeYwayChange('pae', e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 sm:px-3 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus-visible:ring-amber-400/40"
                />
              </div>
              <div>
                <label
                  htmlFor="gold-yway-input"
                  className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400"
                >
                  {t('goldYwayUnit')}
                </label>
                <input
                  id="gold-yway-input"
                  type="number"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  placeholder="0"
                  value={yway}
                  onChange={(e) => handleKyatPaeYwayChange('yway', e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 sm:px-3 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus-visible:ring-amber-400/40"
                />
              </div>
            </div>
          )}

          {effectiveWeightYway > 0 && (
            <p className="tabular-nums mt-2 text-xs font-medium text-amber-800 dark:text-amber-200">
              {formatGoldWeight(effectiveWeightYway, weightLabels)} ·{' '}
              {ywayToGrams(effectiveWeightYway).toFixed(2)} {t('goldGramsShort')}
            </p>
          )}
        </div>

        {/* Purity */}
        <div className="space-y-2">
          <label
            htmlFor="gold-purity-select"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            {t('goldPurityLabel')}
          </label>
          <CustomSelect
            id="gold-purity-select"
            ariaLabel={t('goldPurityLabel')}
            value={puritySelect}
            onChange={(val) => {
              setPuritySelect(val);
              if (val !== CUSTOM_PURITY_SENTINEL && !editingTx) {
                const preset = goldSettings?.prices_by_purity?.[val];
                if (preset?.price_per_kyat > 0) {
                  setCurrency(preset.currency || 'MMK');
                  setPricePerKyat(String(preset.price_per_kyat));
                  if (effectiveWeightYway > 0) {
                    setTotalAmount(
                      String(
                        Math.round(
                          (effectiveWeightYway / YWAY_PER_KYAT) *
                            preset.price_per_kyat
                        )
                      )
                    );
                  }
                }
              }
            }}
            options={[
              ...purityChoices.map((p) => ({ value: p, label: p })),
              { value: CUSTOM_PURITY_SENTINEL, label: t('goldPurityCustomOption') },
            ]}
          />
          {puritySelect === CUSTOM_PURITY_SENTINEL && (
            <div>
              <label htmlFor="gold-custom-purity-input" className="sr-only">
                {t('goldCustomPurityLabel')}
              </label>
              <input
                id="gold-custom-purity-input"
                type="text"
                maxLength={40}
                placeholder={t('goldPurityCustomPlaceholder')}
                value={customPurity}
                onChange={(e) => setCustomPurity(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus:bg-slate-800 dark:focus-visible:ring-amber-400/40"
              />
            </div>
          )}
          {txType === 'sell' &&
            effectiveWeightYway > heldPurityYway + 0.0001 && (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                {t('goldInsufficientWarning', {
                  held: formatGoldWeight(heldPurityYway, weightLabels),
                })}
              </p>
            )}
        </div>

        {/* Price & Currency */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="gold-price-per-kyat"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('goldPricePerKyatLabel')}
            </label>
            <input
              id="gold-price-per-kyat"
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              placeholder="5850000"
              value={pricePerKyat}
              onChange={(e) => handlePricePerKyatChange(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus:bg-slate-800 dark:focus-visible:ring-amber-400/40"
            />
          </div>

          <div>
            <label
              htmlFor="gold-currency-select"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('currencyLabel')}
            </label>
            <CustomSelect
              id="gold-currency-select"
              ariaLabel={t('currencyLabel')}
              value={currency}
              onChange={setCurrency}
              options={CURRENCY_LIST.map((c) => ({
                value: c.code,
                label: `${c.code} — ${tCurrency(c.code)}`,
              }))}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="gold-total-amount"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {txType === 'sell' ? t('goldSaleValueLabel') : t('goldValueLabel')}
            </label>
            <input
              id="gold-total-amount"
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              placeholder="0"
              value={totalAmount}
              onChange={(e) => handleTotalAmountChange(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus:bg-slate-800 dark:focus-visible:ring-amber-400/40"
            />
          </div>

          <div>
            <label
              htmlFor="gold-making-fee"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {txType === 'sell'
                ? t('goldSaleDeductionLabel')
                : t('goldMakingFeeLabel')}
            </label>
            <input
              id="gold-making-fee"
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              placeholder="0"
              value={makingFee}
              onChange={(e) => setMakingFee(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus:bg-slate-800 dark:focus-visible:ring-amber-400/40"
            />
          </div>
        </div>

        {netCashFlow > 0 && (
          <div className="flex items-center justify-between rounded-xl bg-slate-100/80 px-3 py-2 text-xs dark:bg-slate-800/80">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              {txType === 'sell'
                ? t('goldNetProceedsLabel')
                : t('goldTotalCashOutLabel')}
            </span>
            <span className="tabular-nums font-bold text-slate-900 dark:text-slate-100">
              {formatMoney(netCashFlow, currency, { preserveDecimals: true })}
            </span>
          </div>
        )}

        {/* Funding Source / Proceeds Destination */}
        <div className="space-y-2">
          <span
            id="gold-funding-source-label"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            {txType === 'sell'
              ? t('goldProceedsDestLabel')
              : t('goldFundingSourceLabel')}
          </span>
          <div
            role="radiogroup"
            aria-labelledby="gold-funding-source-label"
            className="space-y-1.5"
          >
            {sourceList.map((opt) => {
              const selected = fundingSource === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setFundingSource(opt.id)}
                  className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                    selected
                      ? 'border-amber-500 bg-amber-50/70 dark:border-amber-400 dark:bg-amber-950/35'
                      : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      selected
                        ? 'border-amber-600 bg-amber-600 dark:border-amber-400 dark:bg-amber-400'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {selected && (
                      <span className="h-1.5 w-1.5 rounded-full bg-white dark:bg-slate-950" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {opt.title}
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {opt.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {(fundingSource === 'transfer_pot' ||
            fundingSource === 'deposit_pot') && (
            <div className="pt-1">
              <label
                htmlFor="gold-pot-select"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('goldSelectPotLabel')}
              </label>
              <CustomSelect
                id="gold-pot-select"
                ariaLabel={t('goldSelectPotLabel')}
                value={savingsGoalId}
                onChange={setSavingsGoalId}
                options={[
                  ...(fundingSource === 'deposit_pot'
                    ? [{ value: '', label: t('goldUnassignedPotOption') }]
                    : []),
                  ...savingsGoals.map((g) => ({
                    value: g.id,
                    label: g.name,
                  })),
                ]}
              />
            </div>
          )}
        </div>

        {/* Date & Note */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="gold-tx-date-picker"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('dateLabel')}
            </label>
            <CustomDatePicker
              id="gold-tx-date-picker"
              ariaLabel={t('dateLabel')}
              value={txDate}
              onChange={setTxDate}
            />
          </div>
          <div>
            <label
              htmlFor="gold-note-input"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('noteLabel')}
            </label>
            <input
              id="gold-note-input"
              type="text"
              maxLength={500}
              placeholder={t('notePlaceholderSavings')}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus:bg-slate-800 dark:focus-visible:ring-amber-400/40"
            />
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
          >
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="h-10 w-full rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:w-auto dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {t('cancel')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60 sm:w-auto dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{editingTx ? t('saveChanges') : t('goldSaveTxBtn')}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
