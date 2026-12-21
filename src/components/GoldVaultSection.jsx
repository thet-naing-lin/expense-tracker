import { memo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Coins,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { formatMoney } from '../lib/currency.js';
import { formatExpenseDate } from '../lib/expenses.js';
import {
  formatGoldWeight,
  getGoldTxCashAmount,
  ywayToGrams,
} from '../lib/gold.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { Tooltip } from './Tooltip.jsx';

const FUNDING_BADGE_MAP = {
  monthly_savings: {
    key: 'goldBadgeMonthly',
    cls: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300',
  },
  extra_savings: {
    key: 'goldBadgeExtra',
    cls: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
  },
  transfer_pot: {
    key: 'goldBadgeTransferPot',
    cls: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  gold_only: {
    key: 'goldBadgeGoldOnly',
    cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  },
  deposit_pot: {
    key: 'goldBadgeDepositPot',
    cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  add_income: {
    key: 'goldBadgeAddIncome',
    cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
};

export const GoldVaultSection = memo(function GoldVaultSection({
  goldTransactions = [],
  portfolio,
  savingsGoals = [],
  displayCurrency,
  onOpenBuyGold,
  onOpenSellGold,
  onEditGoldTx,
  onDeleteGoldTx,
  onOpenGoldSettings,
  deletingGoldId,
}) {
  const { t, locale } = useI18n();
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [showAllHistory, setShowAllHistory] = useState(false);

  const weightLabels = {
    kyat: t('goldKyatUnit'),
    pae: t('goldPaeUnit'),
    yway: t('goldYwayUnit'),
  };

  const goalNameMap = new Map(savingsGoals.map((g) => [g.id, g.name]));
  const visibleTxs = showAllHistory
    ? goldTransactions
    : goldTransactions.slice(0, 6);

  const activePurities = (portfolio?.purities || []).filter(
    (p) => p.weightYway > 0 || p.realizedProfitDisplay !== 0
  );

  const targetClampedPct = Math.max(
    0,
    Math.min(100, portfolio?.targetProgressPercent || 0)
  );
  const targetReached =
    (portfolio?.targetYway || 0) > 0 &&
    (portfolio?.totalWeightYway || 0) >= portfolio.targetYway;

  const totalProfit = portfolio?.totalProfitDisplay || 0;
  const isProfit = totalProfit >= 0;

  return (
    <section
      aria-label={t('goldVaultTitle')}
      className="treasury-card rounded-2xl border border-amber-300/70 bg-gradient-to-br from-white via-white to-amber-50/45 p-4 sm:p-5 dark:border-amber-700/40 dark:from-slate-900 dark:via-slate-900 dark:to-amber-950/20"
    >
      <div className="flex flex-col gap-3.5 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-300">
              <Coins className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t('goldVaultTitle')}
            </h2>
            {portfolio?.transactionCount > 0 && portfolio?.pricedHoldingsCount > 0 && (
              <span
                className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isProfit
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {isProfit ? (
                  <TrendingUp className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <TrendingDown className="h-3 w-3" aria-hidden="true" />
                )}
                {isProfit ? '+' : ''}
                {formatMoney(totalProfit, displayCurrency, { compact: true })}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('goldVaultSubtitle')}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center lg:shrink-0">
          <Tooltip content={t('tipGoldPricesTarget')}>
            <button
              type="button"
              onClick={onOpenGoldSettings}
              className="col-span-2 inline-flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 sm:col-span-1 sm:h-9 sm:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t('goldPricesTargetBtn')}</span>
            </button>
          </Tooltip>
          <Tooltip content={t('tipGoldSell')}>
            <button
              type="button"
              onClick={onOpenSellGold}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-200 bg-amber-50/70 px-3 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 sm:h-9 sm:w-auto dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/70"
            >
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t('goldSellBtn')}</span>
            </button>
          </Tooltip>
          <Tooltip content={t('tipGoldBuy')}>
            <button
              type="button"
              onClick={onOpenBuyGold}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-amber-600 px-3 text-xs font-semibold text-white transition hover:bg-amber-700 sm:h-9 sm:w-auto dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t('goldBuyBtn')}</span>
            </button>
          </Tooltip>
        </div>
      </div>

      {portfolio?.targetYway > 0 ? (
        <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50/50 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {t('goldTargetLabel')}:{' '}
              <span className="tabular-nums">
                {formatGoldWeight(portfolio.totalWeightYway, weightLabels)} /{' '}
                {formatGoldWeight(portfolio.targetYway, weightLabels)}
              </span>
            </span>
            <span
              className={`tabular-nums font-bold ${
                targetReached
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-800 dark:text-amber-300'
              }`}
            >
              {targetReached
                ? t('goldTargetReached', {
                    pct: portfolio.targetProgressPercent.toFixed(0),
                  })
                : t('goldTargetProgress', {
                    pct: portfolio.targetProgressPercent.toFixed(1),
                    remaining: formatGoldWeight(
                      portfolio.remainingTargetYway,
                      weightLabels
                    ),
                  })}
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                targetReached
                  ? 'bg-emerald-500'
                  : 'bg-amber-500 dark:bg-amber-400'
              }`}
              style={{ width: `${targetClampedPct}%` }}
            />
          </div>
        </div>
      ) : (
        goldTransactions.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-amber-200/80 bg-amber-50/30 px-3.5 py-2.5 text-xs text-slate-600 dark:border-amber-900/40 dark:bg-amber-950/15 dark:text-slate-400">
            <span>{t('goldNoTargetHint')}</span>
            <button
              type="button"
              onClick={onOpenGoldSettings}
              className="font-semibold text-amber-700 underline underline-offset-2 hover:text-amber-900 dark:text-amber-300 dark:hover:text-amber-200"
            >
              {t('goldPricesTargetBtn')}
            </button>
          </div>
        )
      )}

      {goldTransactions.length === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-amber-200 bg-amber-50/30 px-4 py-6 text-center dark:border-amber-900/40 dark:bg-amber-950/15">
          <Coins className="mb-2 h-6 w-6 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {t('goldEmptyTitle')}
          </p>
          <p className="mt-0.5 max-w-md text-xs text-slate-500 dark:text-slate-400">
            {t('goldEmptyHint')}
          </p>
          <button
            type="button"
            onClick={onOpenBuyGold}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t('goldBuyBtn')}
          </button>
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0 rounded-xl border border-amber-200/70 bg-amber-50/40 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800/80 dark:text-amber-300/80">
                {t('goldTotalHeldLabel')}
              </p>
              <p className="tabular-nums mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
                {formatGoldWeight(portfolio.totalWeightYway, weightLabels)}
              </p>
              <p className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                {portfolio.totalWeightGrams.toFixed(2)} {t('goldGramsShort')}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/50">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('goldCurrentValueLabel')}
              </p>
              <p className="tabular-nums mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
                {formatMoney(portfolio.totalCurrentValueDisplay, displayCurrency)}
              </p>
              <p className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                {portfolio.unpricedHoldingsCount > 0 && portfolio.pricedHoldingsCount === 0
                  ? t('goldUnpricedBadge')
                  : `${t('goldCostBasisLabel')}: ${formatMoney(
                      portfolio.totalRemainingCostDisplay,
                      displayCurrency,
                      { compact: true }
                    )}`}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/50">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('goldCostBasisLabel')}
              </p>
              <p className="tabular-nums mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
                {formatMoney(portfolio.totalRemainingCostDisplay, displayCurrency)}
              </p>
              <p className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                {t('goldTxCountShort', { count: portfolio.transactionCount })}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/50">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('goldProfitLossLabel')}
              </p>
              <p
                className={`tabular-nums mt-1 text-base font-bold ${
                  totalProfit >= 0
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {totalProfit >= 0 ? '+' : ''}
                {formatMoney(totalProfit, displayCurrency)}
              </p>
              <p className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                {t('goldUnrealizedLabel')}:{' '}
                {portfolio.totalUnrealizedProfitDisplay >= 0 ? '+' : ''}
                {formatMoney(portfolio.totalUnrealizedProfitDisplay, displayCurrency, {
                  compact: true,
                })}
                {portfolio.totalRealizedProfitDisplay !== 0 && (
                  <>
                    {' · '}
                    {t('goldRealizedLabel')}:{' '}
                    {portfolio.totalRealizedProfitDisplay >= 0 ? '+' : ''}
                    {formatMoney(portfolio.totalRealizedProfitDisplay, displayCurrency, {
                      compact: true,
                    })}
                  </>
                )}
              </p>
            </div>
          </div>

          {portfolio.unpricedHoldingsCount > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200">
              <span>
                {t('goldSetPricesPrompt', {
                  count: portfolio.unpricedHoldingsCount,
                })}
              </span>
              <button
                type="button"
                onClick={onOpenGoldSettings}
                className="font-semibold underline underline-offset-2 hover:text-amber-950 dark:hover:text-amber-100"
              >
                {t('goldSetPricesAction')}
              </button>
            </div>
          )}

          {activePurities.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('goldHoldingsByPurity')}
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {activePurities.map((item) => {
                  const pnlPositive = item.unrealizedProfitDisplay >= 0;
                  return (
                    <div
                      key={item.purity}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                          {item.purity}
                        </span>
                        {item.hasMarketPrice ? (
                          <span
                            className={`tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              pnlPositive
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            }`}
                          >
                            {pnlPositive ? '+' : ''}
                            {item.unrealizedProfitPct.toFixed(1)}%
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={onOpenGoldSettings}
                            className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-200 dark:bg-amber-950/70 dark:text-amber-300"
                          >
                            {t('goldUnpricedBadge')}
                          </button>
                        )}
                      </div>

                      <p className="tabular-nums mt-1.5 text-sm font-bold text-amber-700 dark:text-amber-300">
                        {formatGoldWeight(item.weightYway, weightLabels)}{' '}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({item.weightGrams.toFixed(2)} {t('goldGramsShort')})
                        </span>
                      </p>

                      <div className="mt-2 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                        <div className="flex justify-between gap-2">
                          <span>{t('goldAvgBuyLabel')}:</span>
                          <span className="tabular-nums font-medium">
                            {formatMoney(item.avgBuyPricePerKyatDisplay, displayCurrency, {
                              compact: true,
                            })}
                            {t('goldPerKyatSuffix')}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span>{t('goldMarketLabel')}:</span>
                          <span className="tabular-nums font-medium">
                            {item.hasMarketPrice
                              ? `${formatMoney(
                                  item.marketPricePerKyatDisplay,
                                  displayCurrency,
                                  { compact: true }
                                )}${t('goldPerKyatSuffix')}`
                              : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2 font-semibold text-slate-800 dark:text-slate-100">
                          <span>{t('goldCurrentValueLabel')}:</span>
                          <span className="tabular-nums">
                            {formatMoney(item.currentValueDisplay, displayCurrency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('goldRecentTxTitle', { count: goldTransactions.length })}
              </h3>
              {goldTransactions.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllHistory((prev) => !prev)}
                  className="text-xs font-semibold text-amber-700 hover:underline dark:text-amber-300"
                >
                  {showAllHistory
                    ? t('goldShowLess')
                    : t('goldViewAll', { count: goldTransactions.length })}
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
              {visibleTxs.map((tx) => {
                const isSell = tx.tx_type === 'sell';
                const cashAmount = getGoldTxCashAmount(tx);
                const badgeMeta =
                  FUNDING_BADGE_MAP[tx.funding_source] ||
                  FUNDING_BADGE_MAP.gold_only;
                const potName = tx.savings_goal_id
                  ? goalNameMap.get(tx.savings_goal_id)
                  : null;
                const isConfirming = confirmDeleteId === tx.id;
                const isDeleting = deletingGoldId === tx.id;

                return (
                  <div
                    key={tx.id}
                    className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            isSell
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {isSell ? (
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <ArrowDownLeft className="h-3 w-3" aria-hidden="true" />
                          )}
                          {isSell ? t('goldSellBtn') : t('goldBuyBtn')}
                        </span>
                        <span className="tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100">
                          {formatGoldWeight(tx.weight_yway, weightLabels)}
                        </span>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {tx.purity}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${badgeMeta.cls}`}
                        >
                          {t(badgeMeta.key)}
                          {potName ? `: ${potName}` : ''}
                        </span>
                      </div>
                      <p className="tabular-nums break-words text-xs text-slate-500 dark:text-slate-400">
                        {formatExpenseDate(tx.tx_date, locale)} ·{' '}
                        {ywayToGrams(tx.weight_yway).toFixed(2)}{' '}
                        {t('goldGramsShort')}
                        {tx.note ? ` · ${tx.note}` : ''}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                      <div className="text-left sm:text-right">
                        <p className="tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100">
                          {isSell ? '+' : ''}
                          {formatMoney(cashAmount, tx.currency, {
                            preserveDecimals: true,
                          })}
                        </p>
                        {tx.making_fee > 0 && (
                          <p className="tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
                            {t('goldFeePrefix')}{' '}
                            {formatMoney(tx.making_fee, tx.currency, {
                              preserveDecimals: true,
                            })}
                          </p>
                        )}
                      </div>

                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={async () => {
                              await onDeleteGoldTx(tx.id);
                              setConfirmDeleteId(null);
                            }}
                            aria-label={t('confirmDeleteGoldTxAria')}
                            className="inline-flex h-7 items-center gap-1 rounded-lg bg-rose-600 px-2 text-[11px] font-semibold text-white hover:bg-rose-700"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            {t('deleteBtn')}
                          </button>
                          <Tooltip content={t('cancelDeleteGoldTxAria')}>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              aria-label={t('cancelDeleteGoldTxAria')}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </Tooltip>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-0.5">
                          <Tooltip content={t('editGoldTxAria')}>
                            <button
                              type="button"
                              onClick={() => onEditGoldTx(tx)}
                              aria-label={t('editGoldTxAria')}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </Tooltip>
                          <Tooltip content={t('deleteGoldTxAria')}>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(tx.id)}
                              aria-label={t('deleteGoldTxAria')}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </Tooltip>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
});
