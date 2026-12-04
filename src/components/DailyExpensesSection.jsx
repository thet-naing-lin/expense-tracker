import { useState } from 'react';
import { CalendarDays, ChevronDown, ChevronUp, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMoney } from '../lib/currency.js';
import {
  formatDailyHeadingDate,
  formatExpenseDate,
  formatMonthLabel,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';

function DailyTooltip({ active, payload, displayCurrency, t, locale }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
      <p className="font-bold text-slate-900 dark:text-slate-100">
        {formatDailyHeadingDate(item.date, locale)}
      </p>
      <div className="mt-1 space-y-0.5">
        <div className="tabular-nums flex items-center justify-between gap-4">
          <span className="text-slate-500 dark:text-slate-400">
            {t('daySpentSummary')} ({t('entryCount', { count: item.spentCount })})
          </span>
          <span className="font-bold text-slate-900 dark:text-slate-100">
            {formatMoney(item.spent, displayCurrency)}
          </span>
        </div>
        {item.savingsCount > 0 && (
          <div className="tabular-nums flex items-center justify-between gap-4">
            <span className="text-cyan-700 dark:text-cyan-400">
              {t('daySavedSummary')}
            </span>
            <span className="font-semibold text-cyan-800 dark:text-cyan-300">
              {item.netSaved >= 0 ? '+' : ''}
              {formatMoney(item.netSaved, displayCurrency)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

const DEFAULT_VISIBLE_DAYS = 5;

export function DailyExpensesSection({
  dailySummary,
  availableMonths = [],
  selectedDailyMonth,
  onChangeDailyMonth,
  monthLockedByFilter = false,
  selectedDate = 'ALL',
  onSelectDate,
  displayCurrency,
  isDark = false,
}) {
  const { t, locale } = useI18n();
  const [showAllDays, setShowAllDays] = useState(false);

  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';

  const {
    days = [],
    activeDays = [],
    activeSpendingDaysCount = 0,
    avgPerActiveDay = 0,
    highestDay = null,
    todaySpent = 0,
    todaySpentCount = 0,
  } = dailySummary || {};

  const visibleActiveDays = showAllDays
    ? activeDays
    : activeDays.slice(0, DEFAULT_VISIBLE_DAYS);
  const canExpandDays = activeDays.length > DEFAULT_VISIBLE_DAYS;
  const maxDaySpent = highestDay?.spent || 0;

  return (
    <section
      aria-label={t('dailyExpensesTitle')}
      className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-400">
            <CalendarDays className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t('dailyExpensesTitle')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('dailyExpensesSubtitle', {
                month: formatMonthLabel(selectedDailyMonth, { locale }),
                currency: displayCurrency,
              })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedDate !== 'ALL' && (
            <button
              type="button"
              onClick={() => onSelectDate('ALL')}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('clearDaySelection')}</span>
            </button>
          )}

          {!monthLockedByFilter && availableMonths.length > 0 && (
            <div>
              <label htmlFor="daily-month-select" className="sr-only">
                {t('selectDailyMonthLabel')}
              </label>
              <select
                id="daily-month-select"
                aria-label={t('selectDailyMonthLabel')}
                value={selectedDailyMonth}
                onChange={(e) => onChangeDailyMonth(e.target.value)}
                className="h-9 cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 transition hover:border-slate-300 focus:border-slate-900 focus:bg-white focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
              >
                {availableMonths.map((month) => (
                  <option key={month} value={month}>
                    {formatMonthLabel(month, { locale })}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Daily KPI Strip */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('todaySpentLabel')}
          </p>
          <p className="tabular-nums mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
            {formatMoney(todaySpent, displayCurrency)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {todaySpentCount > 0
              ? t('entryCount', { count: todaySpentCount })
              : t('noSpendingToday')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('dailyAvgLabel')}
          </p>
          <p className="tabular-nums mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
            {formatMoney(avgPerActiveDay, displayCurrency)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('activeDaysMeta', { count: activeSpendingDaysCount })}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('peakDayLabel')}
          </p>
          <p className="tabular-nums mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
            {highestDay ? formatMoney(highestDay.spent, displayCurrency) : '—'}
          </p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {highestDay
              ? `${formatExpenseDate(highestDay.date, locale)} • ${t('entryCount', {
                  count: highestDay.spentCount,
                })}`
              : t('noPeakDayYet')}
          </p>
        </div>
      </div>

      {/* Daily Trend Chart & Active Days Breakdown */}
      {activeDays.length === 0 ? (
        <div className="mt-4 flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center dark:border-slate-700 dark:bg-slate-800/40">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            {t('noDailySpending')}
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            {t('noDailySpendingHint')}
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="h-48 w-full min-w-0 sm:h-52">
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              initialDimension={{ width: 320, height: 200 }}
            >
              <BarChart
                data={days}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={gridStroke}
                />
                <XAxis
                  dataKey="dayLabel"
                  interval="preserveStartEnd"
                  minTickGap={14}
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                  tickFormatter={(val) =>
                    formatMoney(val, displayCurrency, { compact: true })
                  }
                />
                <Tooltip
                  cursor={{
                    fill: isDark
                      ? 'rgba(148, 163, 184, 0.08)'
                      : 'rgba(15, 23, 42, 0.04)',
                  }}
                  content={
                    <DailyTooltip
                      displayCurrency={displayCurrency}
                      t={t}
                      locale={locale}
                    />
                  }
                />
                <Bar
                  dataKey="spent"
                  name={t('daySpentSummary')}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={18}
                  cursor="pointer"
                  onClick={(entry) => {
                    const dayItem = entry?.payload || entry;
                    if (
                      dayItem?.date &&
                      (dayItem.spentCount > 0 || dayItem.savingsCount > 0)
                    ) {
                      onSelectDate(
                        selectedDate === dayItem.date ? 'ALL' : dayItem.date
                      );
                    }
                  }}
                >
                  {days.map((entry) => {
                    const isSelected = selectedDate === entry.date;
                    const dimmed = selectedDate !== 'ALL' && !isSelected;
                    let fill = '#f97316';
                    if (isSelected) {
                      fill = isDark ? '#34d399' : '#0f172a';
                    } else if (entry.isToday) {
                      fill = '#ea580c';
                    }
                    return (
                      <Cell
                        key={entry.date}
                        fill={fill}
                        fillOpacity={dimmed ? 0.3 : 1}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              {t('dailyBreakdownHint')}
            </p>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
              {visibleActiveDays.map((day) => {
                const isSelected = selectedDate === day.date;
                const widthPct =
                  maxDaySpent > 0 && day.spent > 0
                    ? Math.max(4, Math.min(100, (day.spent / maxDaySpent) * 100))
                    : 0;
                const savedFormatted = `${day.netSaved >= 0 ? '+' : ''}${formatMoney(
                  day.netSaved,
                  displayCurrency
                )}`;

                return (
                  <button
                    key={day.date}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectDate(isSelected ? 'ALL' : day.date)}
                    className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition first:rounded-t-xl last:rounded-b-xl ${
                      isSelected
                        ? 'bg-slate-900/5 ring-1 ring-inset ring-slate-900/15 dark:bg-emerald-500/10 dark:ring-emerald-500/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {formatDailyHeadingDate(day.date, locale)}
                        </span>
                        {day.isToday && (
                          <span className="rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-orange-800 dark:bg-orange-950/70 dark:text-orange-300">
                            {t('todayBadge')}
                          </span>
                        )}
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {t('entryCount', { count: day.spentCount + day.savingsCount })}
                        </span>
                        {day.savingsCount > 0 && (
                          <span className="tabular-nums rounded-md bg-cyan-50 px-1.5 py-0.5 text-[11px] font-medium text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300">
                            {t('daySavingsMeta', { amount: savedFormatted })}
                          </span>
                        )}
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isSelected
                              ? 'bg-slate-900 dark:bg-emerald-400'
                              : 'bg-orange-500'
                          }`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>

                    <span className="tabular-nums shrink-0 text-sm font-bold text-slate-900 dark:text-slate-100">
                      {formatMoney(day.spent, displayCurrency)}
                    </span>
                  </button>
                );
              })}
            </div>

            {canExpandDays && (
              <button
                type="button"
                onClick={() => setShowAllDays((prev) => !prev)}
                className="inline-flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                {showAllDays ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('showFewerDays')}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('showAllActiveDays', { count: activeDays.length })}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
