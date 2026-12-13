import { CURRENCY_CODES } from './constants.js';
import { convertAmount } from './currency.js';

export const YWAY_PER_PAE = 8;
export const PAE_PER_KYAT = 16;
export const YWAY_PER_KYAT = PAE_PER_KYAT * YWAY_PER_PAE; // 128
export const GRAMS_PER_KYAT = 16.606; // Standard Myanmar 16-pae gold tical

export const GOLD_PURITY_PRESETS = [
  '16ပဲရည် (24K)',
  '15ပဲရည်',
  '14ပဲရည် (18K)',
  '12ပဲရည် (14K)',
];

export const DEFAULT_GOLD_PURITY = GOLD_PURITY_PRESETS[0];

export const GOLD_BUY_FUNDING_SOURCES = [
  'monthly_savings',
  'extra_savings',
  'transfer_pot',
  'gold_only',
];

export const GOLD_SELL_DESTINATIONS = [
  'gold_only',
  'deposit_pot',
  'add_income',
];

export const ALL_GOLD_FUNDING_SOURCES = [
  ...GOLD_BUY_FUNDING_SOURCES,
  'deposit_pot',
  'add_income',
];

export const DEFAULT_GOLD_SETTINGS = {
  target_yway: 0,
  prices_by_purity: {},
};

/**
 * Converts Myanmar gold weight components (Kyat / Pae / Yway) into canonical Yway.
 * 1 Kyat = 16 Pae = 128 Yway, 1 Pae = 8 Yway.
 */
export function kyatPaeYwayToYway({ kyat = 0, pae = 0, yway = 0 } = {}) {
  const k = Number(kyat);
  const p = Number(pae);
  const y = Number(yway);
  const safeK = Number.isFinite(k) && k > 0 ? k : 0;
  const safeP = Number.isFinite(p) && p > 0 ? p : 0;
  const safeY = Number.isFinite(y) && y > 0 ? y : 0;
  return Number((safeK * YWAY_PER_KYAT + safeP * YWAY_PER_PAE + safeY).toFixed(4));
}

/**
 * Decomposes canonical Yway into { kyat, pae, yway } with rollover rounding protection.
 */
export function ywayToKyatPaeYway(totalYway) {
  const numeric = Number(totalYway);
  const safeTotal = Number.isFinite(numeric) && numeric > 0 ? numeric : 0;

  let kyat = Math.floor((safeTotal + 1e-9) / YWAY_PER_KYAT);
  const remAfterKyat = Math.max(0, safeTotal - kyat * YWAY_PER_KYAT);
  let pae = Math.floor((remAfterKyat + 1e-9) / YWAY_PER_PAE);
  const remAfterPae = Math.max(0, remAfterKyat - pae * YWAY_PER_PAE);
  let yway = Number(remAfterPae.toFixed(2));

  if (yway >= YWAY_PER_PAE) {
    yway = 0;
    pae += 1;
  }
  if (pae >= PAE_PER_KYAT) {
    pae = 0;
    kyat += 1;
  }

  return { kyat, pae, yway };
}

export function ywayToGrams(totalYway) {
  const numeric = Number(totalYway);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return (numeric / YWAY_PER_KYAT) * GRAMS_PER_KYAT;
}

export function gramsToYway(grams) {
  const numeric = Number(grams);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return Number(((numeric / GRAMS_PER_KYAT) * YWAY_PER_KYAT).toFixed(4));
}

/**
 * Formats a canonical Yway value into readable Kyat / Pae / Yway text.
 */
export function formatGoldWeight(
  totalYway,
  labels = { kyat: 'Kyat', pae: 'Pae', yway: 'Yway' }
) {
  const { kyat, pae, yway } = ywayToKyatPaeYway(totalYway);
  const parts = [];
  if (kyat > 0) parts.push(`${kyat} ${labels.kyat}`);
  if (pae > 0) parts.push(`${pae} ${labels.pae}`);
  if (yway > 0 || parts.length === 0) {
    const ywayStr = Number.isInteger(yway) ? String(yway) : String(Number(yway.toFixed(2)));
    parts.push(`${ywayStr} ${labels.yway}`);
  }
  return parts.join(' ');
}

/**
 * Normalizes `user_settings.gold_settings` JSONB safely.
 */
export function normalizeGoldSettings(raw) {
  const targetRaw = Number(raw?.target_yway ?? 0);
  const target_yway =
    Number.isFinite(targetRaw) && targetRaw >= 0
      ? Number(targetRaw.toFixed(4))
      : 0;

  const prices_by_purity = {};
  if (
    raw?.prices_by_purity &&
    typeof raw.prices_by_purity === 'object' &&
    !Array.isArray(raw.prices_by_purity)
  ) {
    for (const [rawKey, entry] of Object.entries(raw.prices_by_purity)) {
      const key = String(rawKey || '').trim().slice(0, 40);
      if (!key) continue;
      const price = Number(entry?.price_per_kyat ?? 0);
      if (!Number.isFinite(price) || price < 0) continue;
      const currency = CURRENCY_CODES.includes(entry?.currency)
        ? entry.currency
        : 'MMK';
      prices_by_purity[key] = {
        price_per_kyat: Number(price.toFixed(4)),
        currency,
      };
    }
  }

  return {
    target_yway,
    prices_by_purity,
  };
}

/**
 * Normalizes and validates gold transaction payloads.
 */
export function sanitizeGoldTransactionPayload(payload) {
  const txType = payload?.tx_type === 'sell' ? 'sell' : 'buy';
  const weightYway = Number(payload?.weight_yway);
  if (!Number.isFinite(weightYway) || weightYway <= 0) {
    throw new Error('Gold weight must be greater than 0.');
  }

  const purity = String(payload?.purity || DEFAULT_GOLD_PURITY).trim().slice(0, 40);
  if (!purity) {
    throw new Error('Gold purity is required.');
  }

  const totalAmount = Number(payload?.total_amount ?? 0);
  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    throw new Error('Gold amount must be 0 or greater.');
  }

  const makingFee = Number(payload?.making_fee ?? 0);
  if (!Number.isFinite(makingFee) || makingFee < 0) {
    throw new Error('Making fee must be 0 or greater.');
  }

  const currency = CURRENCY_CODES.includes(payload?.currency)
    ? payload.currency
    : 'MMK';

  const allowedSources =
    txType === 'sell' ? GOLD_SELL_DESTINATIONS : GOLD_BUY_FUNDING_SOURCES;
  const fallbackSource = txType === 'sell' ? 'gold_only' : 'monthly_savings';
  const fundingSource = allowedSources.includes(payload?.funding_source)
    ? payload.funding_source
    : fallbackSource;

  const txDate = String(payload?.tx_date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(txDate)) {
    throw new Error('Transaction date is required.');
  }

  const note = String(payload?.note || '').trim().slice(0, 500);

  return {
    tx_type: txType,
    weight_yway: Number(weightYway.toFixed(4)),
    purity,
    total_amount: Number(totalAmount.toFixed(4)),
    making_fee: Number(makingFee.toFixed(4)),
    currency,
    funding_source: fundingSource,
    savings_goal_id:
      (fundingSource === 'transfer_pot' || fundingSource === 'deposit_pot') &&
      payload?.savings_goal_id
        ? payload.savings_goal_id
        : null,
    linked_expense_id: payload?.linked_expense_id || null,
    linked_income_id: payload?.linked_income_id || null,
    tx_date: txDate,
    note,
  };
}

/**
 * Sorts gold transactions newest-first for UI display.
 */
export function sortGoldTransactionsNewestFirst(list = []) {
  return [...list].sort((a, b) => {
    const dateCmp = String(b?.tx_date || '').localeCompare(String(a?.tx_date || ''));
    if (dateCmp !== 0) return dateCmp;
    return String(b?.created_at || '').localeCompare(String(a?.created_at || ''));
  });
}

/**
 * Computes net cashflow impact of a gold transaction in its original currency.
 */
export function getGoldTxCashAmount(tx) {
  const base = Number(tx?.total_amount ?? 0);
  const fee = Number(tx?.making_fee ?? 0);
  const safeBase = Number.isFinite(base) && base >= 0 ? base : 0;
  const safeFee = Number.isFinite(fee) && fee >= 0 ? fee : 0;
  if (tx?.tx_type === 'sell') {
    return Math.max(0, safeBase - safeFee);
  }
  return safeBase + safeFee;
}

/**
 * Computes full Gold Vault portfolio metrics using weighted average cost basis per purity.
 */
export function calculateGoldPortfolio(
  goldTransactions = [],
  goldSettings = DEFAULT_GOLD_SETTINGS,
  displayCurrency = 'MMK',
  exchangeRates = null
) {
  const safeSettings = normalizeGoldSettings(goldSettings);
  const chronological = [...(Array.isArray(goldTransactions) ? goldTransactions : [])].sort(
    (a, b) => {
      const dateCmp = String(a?.tx_date || '').localeCompare(String(b?.tx_date || ''));
      if (dateCmp !== 0) return dateCmp;
      return String(a?.created_at || '').localeCompare(String(b?.created_at || ''));
    }
  );

  const buckets = new Map();

  function ensureBucket(purity) {
    if (!buckets.has(purity)) {
      buckets.set(purity, {
        purity,
        weightYway: 0,
        remainingCostDisplay: 0,
        totalBoughtYway: 0,
        totalBoughtCostDisplay: 0,
        totalSoldYway: 0,
        totalSoldProceedsDisplay: 0,
        realizedProfitDisplay: 0,
        txCount: 0,
      });
    }
    return buckets.get(purity);
  }

  for (const tx of chronological) {
    const purity = String(tx?.purity || DEFAULT_GOLD_PURITY).trim() || DEFAULT_GOLD_PURITY;
    const weight = Number(tx?.weight_yway ?? 0);
    if (!Number.isFinite(weight) || weight <= 0) continue;

    const bucket = ensureBucket(purity);
    bucket.txCount += 1;

    const cashAmount = getGoldTxCashAmount(tx);
    const cashDisplay = convertAmount(
      cashAmount,
      tx?.currency || displayCurrency,
      displayCurrency,
      exchangeRates
    );

    if (tx?.tx_type === 'sell') {
      const sellWeight = Math.min(weight, bucket.weightYway);
      const avgCostPerYway =
        bucket.weightYway > 0 ? bucket.remainingCostDisplay / bucket.weightYway : 0;
      const costBasisSold = avgCostPerYway * sellWeight;

      bucket.realizedProfitDisplay += cashDisplay - costBasisSold;
      bucket.weightYway = Number(Math.max(0, bucket.weightYway - weight).toFixed(4));
      bucket.remainingCostDisplay = Math.max(0, bucket.remainingCostDisplay - costBasisSold);
      bucket.totalSoldYway = Number((bucket.totalSoldYway + weight).toFixed(4));
      bucket.totalSoldProceedsDisplay += cashDisplay;
    } else {
      bucket.weightYway = Number((bucket.weightYway + weight).toFixed(4));
      bucket.remainingCostDisplay += cashDisplay;
      bucket.totalBoughtYway = Number((bucket.totalBoughtYway + weight).toFixed(4));
      bucket.totalBoughtCostDisplay += cashDisplay;
    }
  }

  let totalWeightYway = 0;
  let totalRemainingCostDisplay = 0;
  let totalCurrentValueDisplay = 0;
  let totalUnrealizedProfitDisplay = 0;
  let totalRealizedProfitDisplay = 0;
  let pricedHoldingsCount = 0;
  let unpricedHoldingsCount = 0;

  const purities = Array.from(buckets.values())
    .map((b) => {
      const priceEntry = safeSettings.prices_by_purity[b.purity];
      const hasMarketPrice = Boolean(priceEntry && priceEntry.price_per_kyat > 0);
      const marketPricePerKyatDisplay = hasMarketPrice
        ? convertAmount(
            priceEntry.price_per_kyat,
            priceEntry.currency,
            displayCurrency,
            exchangeRates
          )
        : null;

      const currentValueDisplay = hasMarketPrice
        ? (b.weightYway / YWAY_PER_KYAT) * marketPricePerKyatDisplay
        : b.remainingCostDisplay;

      const unrealizedProfitDisplay = hasMarketPrice
        ? currentValueDisplay - b.remainingCostDisplay
        : 0;

      const unrealizedProfitPct =
        hasMarketPrice && b.remainingCostDisplay > 0
          ? (unrealizedProfitDisplay / b.remainingCostDisplay) * 100
          : 0;

      const avgBuyPricePerKyatDisplay =
        b.weightYway > 0 ? (b.remainingCostDisplay / b.weightYway) * YWAY_PER_KYAT : 0;

      if (b.weightYway > 0) {
        if (hasMarketPrice) {
          pricedHoldingsCount += 1;
        } else {
          unpricedHoldingsCount += 1;
        }
      }

      totalWeightYway += b.weightYway;
      totalRemainingCostDisplay += b.remainingCostDisplay;
      totalCurrentValueDisplay += currentValueDisplay;
      totalUnrealizedProfitDisplay += unrealizedProfitDisplay;
      totalRealizedProfitDisplay += b.realizedProfitDisplay;

      return {
        ...b,
        weightGrams: ywayToGrams(b.weightYway),
        hasMarketPrice,
        marketPriceEntry: priceEntry || null,
        marketPricePerKyatDisplay,
        avgBuyPricePerKyatDisplay,
        currentValueDisplay,
        unrealizedProfitDisplay,
        unrealizedProfitPct,
      };
    })
    .sort((a, b) => {
      if (b.weightYway !== a.weightYway) return b.weightYway - a.weightYway;
      return a.purity.localeCompare(b.purity);
    });

  totalWeightYway = Number(totalWeightYway.toFixed(4));
  const totalWeightGrams = ywayToGrams(totalWeightYway);
  const unrealizedProfitPct =
    totalRemainingCostDisplay > 0
      ? (totalUnrealizedProfitDisplay / totalRemainingCostDisplay) * 100
      : 0;

  const targetYway = safeSettings.target_yway;
  const targetProgressPercent =
    targetYway > 0 ? Math.max(0, (totalWeightYway / targetYway) * 100) : 0;
  const remainingTargetYway =
    targetYway > 0 ? Number(Math.max(0, targetYway - totalWeightYway).toFixed(4)) : 0;

  const knownPurities = Array.from(
    new Set([
      ...GOLD_PURITY_PRESETS,
      ...purities.map((p) => p.purity),
      ...Object.keys(safeSettings.prices_by_purity),
    ])
  );

  return {
    totalWeightYway,
    totalWeightGrams,
    totalRemainingCostDisplay,
    totalCurrentValueDisplay,
    totalUnrealizedProfitDisplay,
    unrealizedProfitPct,
    totalRealizedProfitDisplay,
    totalProfitDisplay: totalUnrealizedProfitDisplay + totalRealizedProfitDisplay,
    pricedHoldingsCount,
    unpricedHoldingsCount,
    targetYway,
    targetProgressPercent,
    remainingTargetYway,
    purities,
    knownPurities,
    transactionCount: chronological.length,
  };
}
