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
import { formatDailyHeadingDate } from '../lib/expenses.js';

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

export default function DailyExpensesChart({
  days,
  selectedDate,
  onSelectDate,
  displayCurrency,
  isDark,
  gridStroke,
  tickColor,
  t,
  locale,
}) {
  return (
    <ResponsiveContainer
      width="100%"
      height="100%"
      minWidth={0}
      initialDimension={{ width: 320, height: 200 }}
    >
      <BarChart data={days} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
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
              : 'rgba(34, 27, 18, 0.05)',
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
              onSelectDate(selectedDate === dayItem.date ? 'ALL' : dayItem.date);
            }
          }}
        >
          {days.map((entry) => {
            const isSelected = selectedDate === entry.date;
            const dimmed = selectedDate !== 'ALL' && !isSelected;
            let fill = isDark ? '#475569' : '#64748b';
            if (isSelected) {
              fill = isDark ? '#2dd4bf' : '#0f766e';
            } else if (entry.isToday) {
              fill = isDark ? '#14b8a6' : '#0d9488';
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
  );
}
