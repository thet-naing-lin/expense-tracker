import { useEffect, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { CURRENCY_LIST } from '../lib/constants.js';
import {
  GOLD_PURITY_PRESETS,
  kyatPaeYwayToYway,
  normalizeGoldSettings,
  ywayToKyatPaeYway,
} from '../lib/gold.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { CustomSelect } from './CustomSelect.jsx';
import { ModalShell } from './ModalShell.jsx';

function buildGoldSettingsFormState(goldSettings, knownPurities) {
  const safe = normalizeGoldSettings(goldSettings);
  const targetParts = ywayToKyatPaeYway(safe.target_yway);
  const allPurities = Array.from(
    new Set([
      ...GOLD_PURITY_PRESETS,
      ...(Array.isArray(knownPurities) ? knownPurities : []),
      ...Object.keys(safe.prices_by_purity || {}),
    ])
  );
  return {
    targetKyat: targetParts.kyat > 0 ? String(targetParts.kyat) : '',
    targetPae: targetParts.pae > 0 ? String(targetParts.pae) : '',
    targetYway: targetParts.yway > 0 ? String(targetParts.yway) : '',
    priceRows: allPurities.map((purity) => {
      const entry = safe.prices_by_purity?.[purity];
      return {
        purity,
        price:
          entry && entry.price_per_kyat > 0
            ? String(entry.price_per_kyat)
            : '',
        currency: entry?.currency || 'MMK',
      };
    }),
  };
}

export function GoldSettingsModal({
  isOpen,
  goldSettings,
  knownPurities = GOLD_PURITY_PRESETS,
  onClose,
  onSave,
  saving = false,
}) {
  const { t } = useI18n();
  const initialForm = buildGoldSettingsFormState(goldSettings, knownPurities);
  const [targetKyat, setTargetKyat] = useState(initialForm.targetKyat);
  const [targetPae, setTargetPae] = useState(initialForm.targetPae);
  const [targetYway, setTargetYway] = useState(initialForm.targetYway);
  const [priceRows, setPriceRows] = useState(initialForm.priceRows);
  const [newPurityName, setNewPurityName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setNewPurityName('');
    const next = buildGoldSettingsFormState(goldSettings, knownPurities);
    setTargetKyat(next.targetKyat);
    setTargetPae(next.targetPae);
    setTargetYway(next.targetYway);
    setPriceRows(next.priceRows);
  }, [isOpen, goldSettings, knownPurities]);

  if (!isOpen) return null;

  function handleUpdateRow(index, patch) {
    setPriceRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
    );
  }

  function handleAddCustomPurity() {
    const trimmed = newPurityName.trim().slice(0, 40);
    if (!trimmed) return;
    const exists = priceRows.some(
      (r) => r.purity.toLowerCase() === trimmed.toLowerCase()
    );
    if (!exists) {
      setPriceRows((prev) => [
        ...prev,
        { purity: trimmed, price: '', currency: 'MMK' },
      ]);
    }
    setNewPurityName('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const target_yway = kyatPaeYwayToYway({
      kyat: targetKyat,
      pae: targetPae,
      yway: targetYway,
    });

    const prices_by_purity = {};
    for (const row of priceRows) {
      const priceNum = Number(row.price);
      if (row.price !== '' && (!Number.isFinite(priceNum) || priceNum < 0)) {
        setError(t('goldInvalidPurityPriceError', { purity: row.purity }));
        return;
      }
      if (Number.isFinite(priceNum) && priceNum > 0) {
        prices_by_purity[row.purity] = {
          price_per_kyat: Number(priceNum.toFixed(4)),
          currency: row.currency || 'MMK',
        };
      }
    }

    try {
      await onSave(
        normalizeGoldSettings({
          target_yway,
          prices_by_purity,
        })
      );
    } catch (err) {
      setError(err?.message || t('errSaveGoldSettings'));
    }
  }

  return (
    <ModalShell
      isOpen={isOpen}
      labelledBy="gold-settings-modal-title"
      onClose={onClose}
      disableBackdropClose={saving}
      maxWidthClass="sm:max-w-lg"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2
          id="gold-settings-modal-title"
          className="text-lg font-bold text-slate-900 dark:text-slate-100"
        >
          {t('goldSettingsTitle')}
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

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 dark:border-amber-900/40 dark:bg-amber-950/15">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
            {t('goldTargetSectionTitle')}
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {t('goldTargetHint')}
          </p>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <div>
              <label
                htmlFor="gold-target-kyat"
                className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400"
              >
                {t('goldKyatUnit')}
              </label>
              <input
                id="gold-target-kyat"
                type="number"
                step="any"
                min="0"
                inputMode="decimal"
                placeholder="0"
                value={targetKyat}
                onChange={(e) => setTargetKyat(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus-visible:ring-amber-400/40"
              />
            </div>
            <div>
              <label
                htmlFor="gold-target-pae"
                className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400"
              >
                {t('goldPaeUnit')}
              </label>
              <input
                id="gold-target-pae"
                type="number"
                step="any"
                min="0"
                inputMode="decimal"
                placeholder="0"
                value={targetPae}
                onChange={(e) => setTargetPae(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus-visible:ring-amber-400/40"
              />
            </div>
            <div>
              <label
                htmlFor="gold-target-yway"
                className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400"
              >
                {t('goldYwayUnit')}
              </label>
              <input
                id="gold-target-yway"
                type="number"
                step="any"
                min="0"
                inputMode="decimal"
                placeholder="0"
                value={targetYway}
                onChange={(e) => setTargetYway(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus-visible:ring-amber-400/40"
              />
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              {t('goldPricesSectionTitle')}
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {t('goldPricesHint')}
            </p>
          </div>

          <div className="space-y-2">
            {priceRows.map((row, idx) => (
              <div
                key={row.purity}
                className="grid grid-cols-[1fr_92px] gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5 sm:grid-cols-[1fr_150px_96px] sm:items-center dark:border-slate-800 dark:bg-slate-800/40"
              >
                <span className="col-span-2 truncate text-xs font-semibold text-slate-800 sm:col-span-1 dark:text-slate-200">
                  {row.purity}
                </span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  aria-label={t('marketPriceForPurityAria', { purity: row.purity })}
                  placeholder="0"
                  value={row.price}
                  onChange={(e) =>
                    handleUpdateRow(idx, { price: e.target.value })
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus-visible:ring-amber-400/40"
                />
                <CustomSelect
                  size="sm"
                  ariaLabel={t('currencyForPurityAria', { purity: row.purity })}
                  value={row.currency}
                  onChange={(val) => handleUpdateRow(idx, { currency: val })}
                  options={CURRENCY_LIST.map((c) => ({
                    value: c.code,
                    label: c.code,
                  }))}
                />
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 pt-1 min-[420px]:flex-row min-[420px]:items-center">
            <label htmlFor="gold-add-custom-purity-input" className="sr-only">
              {t('goldAddCustomPurityLabel')}
            </label>
            <input
              id="gold-add-custom-purity-input"
              type="text"
              maxLength={40}
              placeholder={t('goldCustomPurityPlaceholder')}
              value={newPurityName}
              onChange={(e) => setNewPurityName(e.target.value)}
              className="h-9 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 md:text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus:bg-slate-800 dark:focus-visible:ring-amber-400/40"
            />
            <button
              type="button"
              onClick={handleAddCustomPurity}
              className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 min-[420px]:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('goldAddPurityPriceBtn')}</span>
            </button>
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

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-end">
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
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[4px] bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60 sm:w-auto dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{t('goldSaveSettingsBtn')}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
