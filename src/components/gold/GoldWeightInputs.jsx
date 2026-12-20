import { formatGoldWeight, ywayToGrams } from '../../lib/gold.js';
import { useI18n } from '../../lib/I18nContext.jsx';
import { CustomSelect } from '../CustomSelect.jsx';
import { Tooltip } from '../Tooltip.jsx';

export const CUSTOM_PURITY_SENTINEL = '__CUSTOM__';

const KYAT_PAE_YWAY_INPUT_CLASS =
  'h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 sm:px-3 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus-visible:ring-amber-400/40';

/**
 * Renders Kyat/Pae/Yway or Gram weight conversion inputs alongside the
 * gold purity selector and insufficient-holdings warning.
 */
export function GoldWeightInputs({
  useGramsInput,
  grams,
  kyat,
  pae,
  yway,
  onToggleWeightMode,
  onGramsChange,
  onKyatPaeYwayChange,
  effectiveWeightYway,
  weightLabels,
  puritySelect,
  onPurityChange,
  purityChoices,
  customPurity,
  onCustomPurityChange,
  txType,
  heldPurityYway,
}) {
  const { t } = useI18n();

  const kyatPaeYwayFields = [
    { id: 'gold-kyat-input', field: 'kyat', label: t('goldKyatUnit'), value: kyat },
    { id: 'gold-pae-input', field: 'pae', label: t('goldPaeUnit'), value: pae },
    { id: 'gold-yway-input', field: 'yway', label: t('goldYwayUnit'), value: yway },
  ];

  return (
    <>
      {/* Weight Input */}
      <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3 dark:border-amber-900/40 dark:bg-amber-950/15">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t('goldWeightLabel')}
          </span>
          <Tooltip content={t('tipToggleGoldWeightUnit')}>
            <button
              type="button"
              onClick={onToggleWeightMode}
              className="text-xs font-semibold text-amber-700 underline underline-offset-2 hover:text-amber-900 dark:text-amber-300"
            >
              {useGramsInput ? t('goldEnterInKyatPaeYway') : t('goldEnterInGrams')}
            </button>
          </Tooltip>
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
              onChange={(e) => onGramsChange(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus-visible:ring-amber-400/40"
            />
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {kyatPaeYwayFields.map((item) => (
              <div key={item.id}>
                <label
                  htmlFor={item.id}
                  className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400"
                >
                  {item.label}
                </label>
                <input
                  id={item.id}
                  type="number"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  placeholder="0"
                  value={item.value}
                  onChange={(e) => onKyatPaeYwayChange(item.field, e.target.value)}
                  className={KYAT_PAE_YWAY_INPUT_CLASS}
                />
              </div>
            ))}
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
          onChange={onPurityChange}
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
              onChange={(e) => onCustomPurityChange(e.target.value)}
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
    </>
  );
}
