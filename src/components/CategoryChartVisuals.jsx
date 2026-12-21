import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMoney } from '../lib/currency.js';
import { formatMonthLabel } from '../lib/expenses.js';

function CategoryTooltip({ active, payload, displayCurrency, tc, t }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-[4px] border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: item.color }}
        />
        <span>{tc(item.category)}</span>
      </div>
      <p className="tabular-nums mt-1 font-bold text-slate-900 dark:text-slate-100">
        {formatMoney(item.total, displayCurrency)}
      </p>
      <p className="text-slate-500 dark:text-slate-400">
        {item.percentage.toFixed(1)}% • {t('entryCount', { count: item.count })}
      </p>
    </div>
  );
}

function ComparisonTooltip({ active, payload, displayCurrency, t, locale }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  const monthlySaved = item.monthlySaved ?? item.saved ?? 0;
  const extraSaved = item.extraSaved ?? 0;
  const totalOutflow = item.spent + Math.max(0, monthlySaved);
  const rate =
    monthlySaved > 0 && totalOutflow > 0 ? (monthlySaved / totalOutflow) * 100 : 0;

  return (
    <div className="rounded-[4px] border border-slate-300 bg-white px-3 py-2.5 text-xs dark:border-slate-700 dark:bg-slate-900">
      <p className="font-bold text-slate-900 dark:text-slate-100">
        {formatMonthLabel(item.month, { locale })}
      </p>
      <div className="mt-1.5 space-y-1">
        <div className="tabular-nums flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="h-2 w-2 rounded-full bg-slate-900 dark:bg-slate-400" />
            {t('spentLabel')}
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {formatMoney(item.spent, displayCurrency)}
          </span>
        </div>
        <div className="tabular-nums flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            {t('monthlySavedLegend')}
          </span>
          <span className="font-semibold text-cyan-800 dark:text-cyan-300">
            {formatMoney(monthlySaved, displayCurrency)}
          </span>
        </div>
        {extraSaved !== 0 && (
          <>
            <div className="tabular-nums flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 dark:bg-emerald-300" />
                {t('extraSavedLegend')}
              </span>
              <span className="font-semibold text-violet-700 dark:text-violet-300">
                {formatMoney(extraSaved, displayCurrency)}
              </span>
            </div>
            <div className="tabular-nums flex items-center justify-between gap-4 border-t border-slate-100 pt-1 text-[11px] dark:border-slate-800">
              <span className="font-medium text-slate-500 dark:text-slate-400">
                {t('netSavedLegend')}
              </span>
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {formatMoney(item.saved, displayCurrency)}
              </span>
            </div>
          </>
        )}
        {rate > 0 && (
          <p className="tabular-nums border-t border-slate-100 pt-1 text-[11px] font-medium text-emerald-700 dark:border-slate-800 dark:text-emerald-400">
            {t('savingsRateTooltip', { rate: rate.toFixed(1) })}
          </p>
        )}
      </div>
    </div>
  );
}

export function CategoryComparisonChart({
  visibleComparison,
  hasAnyExtraSeries,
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
      initialDimension={{ width: 320, height: 256 }}
    >
      <BarChart
        data={visibleComparison}
        margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
      >
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
        <XAxis
          dataKey="label"
          interval="preserveStartEnd"
          minTickGap={18}
          padding={{ left: 8, right: 8 }}
          tick={{ fontSize: 11, fill: tickColor }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: tickColor }}
          axisLine={false}
          tickLine={false}
          width={54}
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
            <ComparisonTooltip
              displayCurrency={displayCurrency}
              t={t}
              locale={locale}
            />
          }
        />
        <Bar
          dataKey="spent"
          name={t('spentLabel')}
          fill={isDark ? '#877f72' : '#1f1f1f'}
          radius={[2, 2, 0, 0]}
          maxBarSize={28}
        />
        <Bar
          dataKey="chartMonthlySaved"
          stackId="savings"
          name={t('monthlySavedLegend')}
          fill={isDark ? '#5fa37d' : '#2f6f4e'}
          radius={hasAnyExtraSeries ? [0, 0, 0, 0] : [2, 2, 0, 0]}
          maxBarSize={28}
        />
        {hasAnyExtraSeries && (
          <Bar
            dataKey="chartExtraSaved"
            stackId="savings"
            name={t('extraSavedLegend')}
            fill={isDark ? '#89c0a0' : '#6b9c81'}
            radius={[2, 2, 0, 0]}
            maxBarSize={28}
          />
        )}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CategoryBreakdownChart({
  chartType,
  localizedBreakdown,
  displayCurrency,
  isDark,
  gridStroke,
  tickColor,
  t,
  tc,
}) {
  return (
    <ResponsiveContainer
      width="100%"
      height="100%"
      minWidth={0}
      initialDimension={{ width: 320, height: 240 }}
    >
      {chartType === 'pie' ? (
        <PieChart>
          <Pie
            data={localizedBreakdown}
            dataKey="total"
            nameKey="displayCategory"
            cx="50%"
            cy="50%"
            innerRadius={56}
            outerRadius={88}
            paddingAngle={2.5}
            strokeWidth={0}
          >
            {localizedBreakdown.map((entry) => (
              <Cell key={entry.category} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            content={
              <CategoryTooltip
                displayCurrency={displayCurrency}
                tc={tc}
                t={t}
              />
            }
          />
        </PieChart>
      ) : (
        <BarChart
          data={localizedBreakdown}
          margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
          <XAxis
            dataKey="displayCategory"
            interval="preserveStartEnd"
            minTickGap={16}
            padding={{ left: 8, right: 8 }}
            tick={{ fontSize: 10, fill: tickColor }}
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
              <CategoryTooltip
                displayCurrency={displayCurrency}
                tc={tc}
                t={t}
              />
            }
          />
          <Bar dataKey="total" radius={[2, 2, 0, 0]} maxBarSize={28}>
            {localizedBreakdown.map((entry) => (
              <Cell key={entry.category} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      )}
    </ResponsiveContainer>
  );
}
