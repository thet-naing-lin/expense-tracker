import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Pencil,
  PiggyBank,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { convertAmount, formatMoney } from '../lib/currency.js';
import { formatMonthLabel } from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { Tooltip } from './Tooltip.jsx';

export function SavingsSection({
  stats,
  goalsSummary,
  monthlyComparison = [],
  monthlyGoal,
  monthlyGoalCurrency,
  displayCurrency,
  exchangeRates,
  currentMonth,
  onEditMonthlyGoal,
  onOpenNewGoal,
  onEditGoal,
  onDeleteGoal,
  onDepositToGoal,
  onWithdrawFromGoal,
  deletingGoalId,
  savingsPotsEnabled = true,
  onOpenPreferences,
}) {
  const { t, locale } = useI18n();
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState(null);

  const monthlyGoalInDisplay =
    monthlyGoal > 0
      ? convertAmount(
          monthlyGoal,
          monthlyGoalCurrency || displayCurrency,
          displayCurrency,
          exchangeRates
        )
      : 0;

  const monthlySavedForGoal =
    stats.thisMonthMonthlyNetSaved ?? stats.thisMonthNetSaved ?? 0;
  const extraSavedThisMonth = stats.thisMonthExtraNetSaved ?? 0;
  const monthlySavingsRate =
    stats.thisMonthMonthlySavingsRate ?? stats.thisMonthSavingsRate ?? 0;

  const monthlyProgressRaw =
    monthlyGoalInDisplay > 0
      ? (monthlySavedForGoal / monthlyGoalInDisplay) * 100
      : 0;
  const monthlyProgressClamped = Math.max(0, Math.min(100, monthlyProgressRaw));
  const monthlyReached =
    monthlyGoalInDisplay > 0 && monthlySavedForGoal >= monthlyGoalInDisplay;

  const { goals, unassignedNetSaved, unassignedCount } = goalsSummary;
  const monthName = formatMonthLabel(currentMonth, { locale });

  const recentGoalHistory =
    monthlyGoalInDisplay > 0
      ? monthlyComparison
          .filter(
            (m) =>
              m.month === currentMonth ||
              (m.monthlySaved ?? 0) !== 0 ||
              (m.extraSaved ?? 0) !== 0
          )
          .slice(-6)
      : [];
  const completedHistoryMonths = recentGoalHistory.filter(
    (m) => (m.monthlySaved ?? 0) >= monthlyGoalInDisplay
  ).length;
  const currentGoalStreak = (() => {
    let streak = 0;
    for (let i = recentGoalHistory.length - 1; i >= 0; i -= 1) {
      const m = recentGoalHistory[i];
      const hit = (m.monthlySaved ?? 0) >= monthlyGoalInDisplay;
      if (hit) {
        streak += 1;
      } else if (m.month === currentMonth && i === recentGoalHistory.length - 1) {
        // An in-progress current month doesn't break a streak from completed past months.
        continue;
      } else {
        break;
      }
    }
    return streak;
  })();

  return (
    <section
      aria-label={t('savingsSectionAria')}
      className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-col gap-3.5 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/70 dark:text-cyan-300">
              <Target className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t('savingsHub')}
            </h2>
            {monthlySavingsRate > 0 && (
              <span className="tabular-nums rounded-[4px] border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                {t('savingsRateBadge', {
                  rate: monthlySavingsRate.toFixed(1),
                })}
              </span>
            )}
          </div>
          <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
            {t('netSavedMonthLine', {
              month: monthName,
              net: formatMoney(stats.thisMonthNetSaved, displayCurrency),
              deposits: formatMoney(stats.thisMonthDeposits, displayCurrency),
              withdrawals: formatMoney(stats.thisMonthWithdrawals, displayCurrency),
            })}
          </p>
          {extraSavedThisMonth !== 0 && savingsPotsEnabled && (
            <p className="tabular-nums text-xs font-medium text-violet-700 dark:text-violet-300">
              {t('savingsSourceSplitLine', {
                monthly: formatMoney(monthlySavedForGoal, displayCurrency),
                extra: formatMoney(extraSavedThisMonth, displayCurrency),
              })}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center lg:shrink-0">
          <Tooltip content={t('tipEditMonthlyGoal')}>
            <button
              type="button"
              onClick={onEditMonthlyGoal}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 sm:h-9 sm:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
            >
              <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {monthlyGoal > 0 ? t('editMonthlyGoal') : t('setMonthlyGoal')}
              </span>
            </button>
          </Tooltip>
          {savingsPotsEnabled ? (
            <Tooltip content={t('tipNewSavingsGoal')}>
              <button
                type="button"
                onClick={onOpenNewGoal}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] bg-cyan-700 px-3 text-xs font-semibold text-white transition hover:bg-cyan-800 sm:h-9 sm:w-auto dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t('newSavingsGoal')}</span>
              </button>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={() =>
                onDepositToGoal({ id: '', currency: displayCurrency })
              }
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] bg-cyan-700 px-3 text-xs font-semibold text-white transition hover:bg-cyan-800 sm:h-9 sm:w-auto dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
            >
              <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t('deposit')}</span>
            </button>
          )}
        </div>
      </div>

      {monthlyGoalInDisplay > 0 ? (
        <div className="mt-4 rounded-xl border border-cyan-100 bg-cyan-50/50 p-3.5 dark:border-cyan-900/60 dark:bg-cyan-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {t('monthGoalLabel', { month: monthName })}{' '}
              <span className="tabular-nums">
                {formatMoney(monthlyGoalInDisplay, displayCurrency)}
              </span>
              {monthlyGoalCurrency !== displayCurrency && (
                <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                  ({formatMoney(monthlyGoal, monthlyGoalCurrency, { preserveDecimals: true })})
                </span>
              )}
            </span>
            <span
              className={`tabular-nums font-bold ${
                monthlyReached
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-cyan-800 dark:text-cyan-300'
              }`}
            >
              {monthlyReached
                ? t('goalReachedPct', { pct: monthlyProgressRaw.toFixed(0) })
                : t('goalProgressToGo', {
                    pct: monthlyProgressRaw.toFixed(1),
                    remaining: formatMoney(
                      Math.max(0, monthlyGoalInDisplay - monthlySavedForGoal),
                      displayCurrency
                    ),
                  })}
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-[4px] bg-white dark:bg-slate-800">
            <div
              className={`h-full rounded-[4px] transition-all duration-300 ${
                monthlyReached
                  ? 'bg-emerald-600 dark:bg-emerald-400'
                  : 'bg-cyan-600 dark:bg-cyan-400'
              }`}
              style={{ width: `${monthlyProgressClamped}%` }}
            />
          </div>
          {extraSavedThisMonth !== 0 && (
            <p className="tabular-nums mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              {t('monthlyGoalTrackedAmount', {
                amount: formatMoney(monthlySavedForGoal, displayCurrency),
              })}
            </p>
          )}
          {recentGoalHistory.length > 0 && (
            <div className="mt-3 border-t border-cyan-200/70 pt-2.5 dark:border-cyan-900/50">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                <span className="font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {t('monthlyGoalHistoryTitle')}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {currentGoalStreak > 0 && (
                    <span className="tabular-nums inline-flex items-center gap-1 rounded-[4px] border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/70 dark:text-emerald-300">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      {t('goalCurrentStreak', { count: currentGoalStreak })}
                    </span>
                  )}
                  <span className="tabular-nums font-semibold text-emerald-700 dark:text-emerald-300">
                    {t('goalStreakHitCount', {
                      hit: completedHistoryMonths,
                      total: recentGoalHistory.length,
                    })}
                  </span>
                </div>
              </div>
              <div
                className={`grid gap-1.5 ${
                  recentGoalHistory.length === 1
                    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                    : recentGoalHistory.length === 2
                      ? 'grid-cols-2 sm:grid-cols-2 lg:grid-cols-4'
                      : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
                }`}
              >
                {recentGoalHistory.map((m) => {
                  const mSaved = m.monthlySaved ?? 0;
                  const mExtra = m.extraSaved ?? 0;
                  const hit = mSaved >= monthlyGoalInDisplay;
                  const isCurrent = m.month === currentMonth;
                  const miniPct = Math.max(
                    0,
                    Math.min(100, (mSaved / monthlyGoalInDisplay) * 100)
                  );
                  const savedCompact = formatMoney(mSaved, displayCurrency, {
                    compact: true,
                  });
                  const targetCompact = formatMoney(
                    monthlyGoalInDisplay,
                    displayCurrency,
                    { compact: true }
                  );
                  const savedShort =
                    displayCurrency === 'MMK'
                      ? savedCompact.replace(/\s*MMK$/, '')
                      : savedCompact;
                  return (
                    <div
                      key={m.month}
                      className={`rounded-lg border px-2.5 py-2 ${
                        hit
                          ? 'border-emerald-200/80 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/25'
                          : isCurrent
                            ? 'border-cyan-200 bg-white/95 dark:border-cyan-800/70 dark:bg-slate-900/80'
                            : 'border-cyan-100 bg-white/80 dark:border-cyan-900/50 dark:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {m.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 font-semibold ${
                            hit
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : isCurrent
                                ? 'text-cyan-700 dark:text-cyan-300'
                                : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {hit && <Check className="h-3 w-3" aria-hidden="true" />}
                          {hit
                            ? t('goalHitShort')
                            : isCurrent
                              ? t('goalInProgressShort')
                              : t('goalMissedShort')}
                        </span>
                      </div>
                      <p className="tabular-nums mt-0.5 truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {isCurrent && !hit ? (
                          <>
                            {savedShort}{' '}
                            <span className="font-normal text-slate-500 dark:text-slate-400">
                              / {targetCompact}
                            </span>
                          </>
                        ) : (
                          savedCompact
                        )}
                      </p>
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-[4px] bg-slate-200/80 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-[4px] ${
                            hit
                              ? 'bg-emerald-500'
                              : isCurrent
                                ? 'bg-cyan-500 dark:bg-cyan-400'
                                : 'bg-slate-400 dark:bg-slate-600'
                          }`}
                          style={{ width: `${miniPct}%` }}
                        />
                      </div>
                      {mExtra !== 0 && (
                        <p className="tabular-nums mt-1 text-[11px] font-medium text-violet-700 dark:text-violet-300">
                          +{formatMoney(mExtra, displayCurrency, { compact: true })}{' '}
                          {t('extraSourcePill')}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
          <span>{t('noMonthlyGoalPrompt')}</span>
          <button
            type="button"
            onClick={onEditMonthlyGoal}
            className="font-semibold text-cyan-700 underline underline-offset-2 hover:text-cyan-900 dark:text-cyan-400 dark:hover:text-cyan-300"
          >
            {t('setGoalLink')}
          </button>
        </div>
      )}

      <div className="mt-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('savingsPotsTitle', { count: goals.length })}
          </h3>
          {unassignedCount > 0 && (
            <span className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
              {t('generalUnassigned')}{' '}
              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                {formatMoney(unassignedNetSaved, displayCurrency)}
              </strong>{' '}
              ({unassignedCount})
            </span>
          )}
        </div>

        {goals.length === 0 ? (
          !savingsPotsEnabled ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-5 text-center dark:border-slate-700 dark:bg-slate-800/40">
              <div className="flex w-full max-w-xs flex-wrap items-center justify-center gap-2 sm:w-auto sm:max-w-none">
                <button
                  type="button"
                  onClick={() =>
                    onDepositToGoal({ id: '', currency: displayCurrency })
                  }
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700 sm:h-9 sm:flex-none dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                >
                  <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('deposit')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onWithdrawFromGoal({ id: '', currency: displayCurrency })
                  }
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:h-9 sm:flex-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('withdraw')}</span>
                </button>
              </div>
              {onOpenPreferences && (
                <button
                  type="button"
                  onClick={onOpenPreferences}
                  className="mt-3 text-xs font-medium text-cyan-700 underline underline-offset-2 hover:text-cyan-900 dark:text-cyan-400 dark:hover:text-cyan-300"
                >
                  {t('enableSavingsPotsLink')}
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-6 text-center dark:border-slate-700 dark:bg-slate-800/40">
              <PiggyBank className="mb-2 h-6 w-6 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {t('createFirstSavingsGoal')}
              </p>
              <p className="mt-0.5 max-w-md text-xs text-slate-500 dark:text-slate-400">
                {t('createFirstSavingsGoalHint')}
              </p>
              <button
                type="button"
                onClick={onOpenNewGoal}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {t('createSavingsGoalBtn')}
              </button>
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {goals.map((goal) => {
              const clampedPct = Math.max(0, Math.min(100, goal.progressPercent));
              const isComplete = goal.progressPercent >= 100;
              const isConfirmingDelete = confirmDeleteGoalId === goal.id;
              const isDeleting = deletingGoalId === goal.id;

              return (
                <article
                  key={goal.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/60"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-[4px]"
                          style={{ backgroundColor: goal.color || '#26656a' }}
                        />
                        <h4 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                          {goal.name}
                        </h4>
                      </div>

                      {isConfirmingDelete ? (
                        <div className="inline-flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={async () => {
                              await onDeleteGoal(goal.id);
                              setConfirmDeleteGoalId(null);
                            }}
                            aria-label={t('confirmDeleteGoalAria', { name: goal.name })}
                            className="inline-flex h-7 items-center gap-1 rounded-lg bg-rose-600 px-2 text-[11px] font-semibold text-white hover:bg-rose-700"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            {t('deleteBtn')}
                          </button>
                          <Tooltip content={t('cancelDeleteAria')}>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteGoalId(null)}
                              aria-label={t('cancelDeleteAria')}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </Tooltip>
                        </div>
                      ) : (
                        <div className="inline-flex shrink-0 items-center gap-0.5">
                          <Tooltip content={t('editGoalAria', { name: goal.name })}>
                            <button
                              type="button"
                              onClick={() => onEditGoal(goal)}
                              aria-label={t('editGoalAria', { name: goal.name })}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white hover:text-slate-800 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </Tooltip>
                          <Tooltip content={t('deleteGoalAria', { name: goal.name })}>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteGoalId(goal.id)}
                              aria-label={t('deleteGoalAria', { name: goal.name })}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </Tooltip>
                        </div>
                      )}
                    </div>

                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <span className="tabular-nums text-base font-bold text-slate-900 dark:text-slate-100">
                        {formatMoney(goal.netSaved, displayCurrency)}
                      </span>
                      <span className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                        {t('ofTarget', {
                          target: formatMoney(goal.targetInDisplay, displayCurrency),
                        })}
                      </span>
                    </div>

                    {goal.currency !== displayCurrency && (
                      <p className="tabular-nums text-right text-[11px] text-slate-400 dark:text-slate-500">
                        {t('targetPrefix')}{' '}
                        {formatMoney(goal.target_amount, goal.currency, {
                          preserveDecimals: true,
                        })}
                      </p>
                    )}

                    {(() => {
                      const monthlyBarColor = goal.color || '#26656a';
                      const extraBarColor =
                        monthlyBarColor.toLowerCase() === '#6e4b7a'
                          ? '#26656a'
                          : '#6e4b7a';
                      const hasExtra = (goal.extraNetSaved ?? 0) !== 0;
                      const showDualBar = (goal.extraNetSaved ?? 0) > 0;
                      const hasMonthlySeg = (goal.monthlyPercent ?? 0) > 0;
                      const hasExtraSeg = (goal.extraPercent ?? 0) > 0;

                      return (
                        <>
                          {showDualBar ? (
                            <div className="mt-2 flex h-2 w-full gap-0.5 overflow-hidden rounded-[4px] bg-slate-200/70 dark:bg-slate-700">
                              {hasMonthlySeg && (
                                <div
                                  className={`h-full min-w-[6px] transition-all duration-300 ${
                                    hasExtraSeg ? 'rounded-l-[4px]' : 'rounded-[4px]'
                                  }`}
                                  style={{
                                    width: `${goal.monthlyPercent}%`,
                                    backgroundColor: monthlyBarColor,
                                  }}
                                />
                              )}
                              {hasExtraSeg && (
                                <div
                                  className={`h-full min-w-[6px] transition-all duration-300 ${
                                    hasMonthlySeg ? 'rounded-r-[4px]' : 'rounded-[4px]'
                                  }`}
                                  style={{
                                    width: `${goal.extraPercent}%`,
                                    backgroundColor: extraBarColor,
                                  }}
                                />
                              )}
                            </div>
                          ) : (
                            <div className="mt-2 h-2 w-full overflow-hidden rounded-[4px] bg-slate-200/70 dark:bg-slate-700">
                              <div
                                className="h-full rounded-[4px] transition-all duration-300"
                                style={{
                                  width: `${clampedPct}%`,
                                  backgroundColor: isComplete
                                    ? '#2f6f4e'
                                    : monthlyBarColor,
                                }}
                              />
                            </div>
                          )}

                          {hasExtra && (
                            <div className="tabular-nums mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                              <span className="inline-flex items-center gap-1">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: monthlyBarColor }}
                                />
                                <span>
                                  {t('monthlySourcePill')}:{' '}
                                  {formatMoney(goal.monthlyNetSaved ?? 0, displayCurrency, {
                                    compact: true,
                                  })}
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: extraBarColor }}
                                />
                                <span>
                                  {t('extraSourcePill')}:{' '}
                                  {formatMoney(goal.extraNetSaved ?? 0, displayCurrency, {
                                    compact: true,
                                  })}
                                </span>
                              </span>
                            </div>
                          )}
                        </>
                      );
                    })()}

                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums font-medium">
                        {goal.progressPercent.toFixed(1)}%
                      </span>
                      <span className="tabular-nums">
                        {isComplete
                          ? t('targetReached')
                          : t('amountLeft', {
                              amount: formatMoney(goal.remaining, displayCurrency),
                            })}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200/70 pt-2.5 dark:border-slate-700/80">
                    <Tooltip content={t('tipGoalDeposit')}>
                      <button
                        type="button"
                        onClick={() => onDepositToGoal(goal)}
                        className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-white px-2 text-xs font-semibold text-emerald-700 ring-1 ring-slate-200 transition hover:border-emerald-300 hover:bg-emerald-50 dark:bg-slate-900 dark:text-emerald-300 dark:ring-slate-700 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/60"
                      >
                        <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('deposit')}</span>
                      </button>
                    </Tooltip>
                    <Tooltip content={t('tipGoalWithdraw')}>
                      <button
                        type="button"
                        onClick={() => onWithdrawFromGoal(goal)}
                        className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-white px-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-amber-50 hover:text-amber-800 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-amber-950/60 dark:hover:text-amber-300"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('withdraw')}</span>
                      </button>
                    </Tooltip>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
