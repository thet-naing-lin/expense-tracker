import { describe, expect, it } from 'vitest';
import {
  calculateGoldPortfolio,
  formatGoldWeight,
  gramsToYway,
  kyatPaeYwayToYway,
  normalizeGoldSettings,
  sanitizeGoldTransactionPayload,
  ywayToGrams,
  ywayToKyatPaeYway,
} from '../lib/gold.js';

describe('gold weight conversions', () => {
  it('converts Kyat / Pae / Yway to canonical Yway and back cleanly', () => {
    const yway = kyatPaeYwayToYway({ kyat: 2, pae: 4, yway: 3.5 });
    expect(yway).toBe(2 * 128 + 4 * 8 + 3.5); // 291.5

    expect(ywayToKyatPaeYway(291.5)).toEqual({
      kyat: 2,
      pae: 4,
      yway: 3.5,
    });
  });

  it('handles rollover rounding near 8 yway and 16 pae', () => {
    expect(ywayToKyatPaeYway(127.999)).toEqual({
      kyat: 1,
      pae: 0,
      yway: 0,
    });
    expect(ywayToKyatPaeYway(7.999)).toEqual({
      kyat: 0,
      pae: 1,
      yway: 0,
    });
  });

  it('converts between yway and grams accurately', () => {
    expect(ywayToGrams(128)).toBeCloseTo(16.606, 3);
    expect(gramsToYway(16.606)).toBeCloseTo(128, 3);
  });

  it('formats Myanmar weights omitting zero components', () => {
    expect(formatGoldWeight(256, { kyat: 'Kyat', pae: 'Pae', yway: 'Yway' })).toBe(
      '2 Kyat'
    );
    expect(formatGoldWeight(0, { kyat: 'Kyat', pae: 'Pae', yway: 'Yway' })).toBe(
      '0 Yway'
    );
    expect(
      formatGoldWeight(128 + 16 + 2.5, { kyat: 'ကျပ်', pae: 'ပဲ', yway: 'ရွေး' })
    ).toBe('1 ကျပ် 2 ပဲ 2.5 ရွေး');
  });
});

describe('gold settings & payload validation', () => {
  it('normalizes gold_settings cleanly', () => {
    const normalized = normalizeGoldSettings({
      target_yway: 640,
      prices_by_purity: {
        '16ပဲရည် (24K)': { price_per_kyat: 6200000, currency: 'MMK' },
        invalid: { price_per_kyat: -10, currency: 'MMK' },
      },
    });
    expect(normalized.target_yway).toBe(640);
    expect(normalized.prices_by_purity['16ပဲရည် (24K)']).toEqual({
      price_per_kyat: 6200000,
      currency: 'MMK',
    });
    expect(normalized.prices_by_purity.invalid).toBeUndefined();
  });

  it('validates and sanitizes buy & sell transactions', () => {
    const buy = sanitizeGoldTransactionPayload({
      tx_type: 'buy',
      weight_yway: 64,
      purity: '16ပဲရည် (24K)',
      total_amount: 2900000,
      making_fee: 10000,
      currency: 'MMK',
      funding_source: 'transfer_pot',
      savings_goal_id: 'pot-1',
      tx_date: '2026-12-10',
      note: ' Bought half kyat ',
    });
    expect(buy.savings_goal_id).toBe('pot-1');
    expect(buy.note).toBe('Bought half kyat');

    const goldOnly = sanitizeGoldTransactionPayload({
      tx_type: 'buy',
      weight_yway: 16,
      purity: '15ပဲရည်',
      total_amount: 700000,
      currency: 'MMK',
      funding_source: 'gold_only',
      savings_goal_id: 'pot-1',
      tx_date: '2026-12-10',
    });
    expect(goldOnly.savings_goal_id).toBeNull();
  });
});

describe('calculateGoldPortfolio', () => {
  it('tracks multi-purity holdings, weighted avg cost, realized and unrealized P/L', () => {
    const transactions = [
      {
        id: 'g1',
        tx_type: 'buy',
        weight_yway: 128, // 1 kyat
        purity: '16ပဲရည် (24K)',
        total_amount: 5000000,
        making_fee: 0,
        currency: 'MMK',
        tx_date: '2026-10-01',
      },
      {
        id: 'g2',
        tx_type: 'buy',
        weight_yway: 128, // 1 kyat
        purity: '16ပဲရည် (24K)',
        total_amount: 5400000,
        making_fee: 0,
        currency: 'MMK',
        tx_date: '2026-11-01',
      },
      {
        id: 'g3',
        tx_type: 'sell',
        weight_yway: 64, // sell 0.5 kyat (avg cost 5.2M/kyat => cost basis 2.6M)
        purity: '16ပဲရည် (24K)',
        total_amount: 3000000,
        making_fee: 0,
        currency: 'MMK',
        tx_date: '2026-11-15',
      },
      {
        id: 'g4',
        tx_type: 'buy',
        weight_yway: 64, // 0.5 kyat of 15-pae
        purity: '15ပဲရည်',
        total_amount: 2500000,
        making_fee: 50000,
        currency: 'MMK',
        tx_date: '2026-12-01',
      },
    ];

    const settings = {
      target_yway: 512, // 4 kyat
      prices_by_purity: {
        '16ပဲရည် (24K)': { price_per_kyat: 6200000, currency: 'MMK' },
        // 15ပဲရည် intentionally unpriced to test fallback to cost basis
      },
    };

    const portfolio = calculateGoldPortfolio(transactions, settings, 'MMK', {
      USD: 1,
      MMK: 4500,
      THB: 34.5,
      SGD: 1.34,
      TWD: 32.5,
    });

    // Remaining: 1.5 kyat (192 yway) of 16-pae + 0.5 kyat (64 yway) of 15-pae = 256 yway
    expect(portfolio.totalWeightYway).toBe(256);
    expect(portfolio.totalRealizedProfitDisplay).toBeCloseTo(400000, 1);

    // 16-pae remaining cost = 7,800,000; current value = 1.5 * 6,200,000 = 9,300,000; unrealized = +1,500,000
    // 15-pae remaining cost = 2,550,000; unpriced -> current value = 2,550,000; unrealized = 0
    expect(portfolio.totalRemainingCostDisplay).toBeCloseTo(10350000, 1);
    expect(portfolio.totalCurrentValueDisplay).toBeCloseTo(11850000, 1);
    expect(portfolio.totalUnrealizedProfitDisplay).toBeCloseTo(1500000, 1);
    expect(portfolio.pricedHoldingsCount).toBe(1);
    expect(portfolio.unpricedHoldingsCount).toBe(1);
    expect(portfolio.targetProgressPercent).toBeCloseTo(50, 2);
    expect(portfolio.remainingTargetYway).toBe(256);
  });
});
