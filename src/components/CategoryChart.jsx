import { useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  PieChart as PieChartIcon,
} from 'lucide-react';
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
import { CategoryIcon } from './CategoryIcon.jsx';

function CategoryTooltip({ active, payload, displayCurrency }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: item.color }}
        />
        <span>{item.category}</span>
      </div>
      <p className="tabular-nums mt-1 font-bold text-slate-900 dark:text-slate-100">
        {formatMoney(item.total, displayCurrency)}
      </p>
      <p className="text-slate-500 dark:text-slate-400">
        {item.percentage.toFixed(1)}% • {item.count}{' '}
        {item.count === 1 ? 'entry' : 'entries'}
      </p>
    </div>
  );
}

function ComparisonTooltip({ active, payload, displayCurrency }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  const totalOutflow = item.spent + Math.max(0, item.saved);
  const rate =
    item.saved > 0 && totalOutflow > 0 ? (item.saved / totalOutflow) * 100 : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
      <p className="font-bold text-slate-900 dark:text-slate-100">
        {formatMonthLabel(item.month)}
      </p>
      <div className="mt-1.5 space-y-1">
        <div className="tabular-nums flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="h-2 w-2 rounded-full bg-orange-500" />
            Spent
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {formatMoney(item.spent, displayCurrency)}
          </span>
        </div>
        <div className="tabular-nums flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="h-2 w-2 rounded-full bg-cyan-500" />
            Net Saved
          </span>
          <span className="font-semibold text-cyan-800 dark:text-cyan-300">
            {formatMoney(item.saved, displayCurrency)}
          </span>
        </div>
        {rate > 0 && (
          <p className="tabular-nums border-t border-slate-100 pt-1 text-[11px] font-medium text-emerald-700 dark:border-slate-800 dark:text-emerald-400">
            Savings rate: {rate.toFixed(1)}%
          </p>
        )}
      </div>
    </div>
  );
}

export function CategoryChart({
  breakdown,
  total,
  monthlyComparison = [],
  displayCurrency,
  isDark = false,
}) {
  const [chartType, setChartType] = useState('pie');

  const isComparison = chartType === 'compare';
  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';

  return (
    <section
      aria-label="Spending breakdown and savings comparison"
      className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isComparison ? 'Savings vs. Spending' : 'Spending Breakdown'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isComparison
              ? `Monthly comparison in ${displayCurrency}`
              : `Spending categories (excluding Savings) in ${displayCurrency}`}
          </p>
        </div>

        <div
          className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
          role="group"
          aria-label="Chart visualization type"
        >
          <button
            type="button"
            onClick={() => setChartType('pie')}
            aria-label="Donut chart"
            aria-pressed={chartType === 'pie'}
            title="Category Donut Chart"
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
              chartType === 'pie'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <PieChartIcon className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setChartType('bar')}
            aria-label="Bar chart"
            aria-pressed={chartType === 'bar'}
            title="Category Bar Chart"
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
              chartType === 'bar'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setChartType('compare')}
            aria-label="Savings vs Spending chart"
            aria-pressed={chartType === 'compare'}
            title="Monthly Savings vs. Spending Comparison"
            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition ${
              chartType === 'compare'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Savings vs. Spend</span>
          </button>
        </div>
      </div>

      {isComparison ? (
        monthlyComparison.length === 0 ? (
          <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center dark:border-slate-700 dark:bg-slate-800/40">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              No monthly history to compare yet
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              Add spending or savings entries to visualize monthly trends.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
                Spending
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-cyan-500" />
                Net Saved
              </span>
            </div>
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
                initialDimension={{ width: 320, height: 256 }}
              >
                <BarChart
                  data={monthlyComparison}
                  margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={gridStroke}
                  />
                  <XAxis
                    dataKey="label"
                    interval={0}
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
                        : 'rgba(15, 23, 42, 0.04)',
                    }}
                    content={
                      <ComparisonTooltip displayCurrency={displayCurrency} />
                    }
                  />
                  <Bar
                    dataKey="spent"
                    name="Spent"
                    fill="#f97316"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="saved"
                    name="Net Saved"
                    fill="#06b6d4"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )
      ) : breakdown.length === 0 ? (
        <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center dark:border-slate-700 dark:bg-slate-800/40">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            No spending category data to chart yet
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            Add spending entries or switch to Savings vs. Spend to see savings trends.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="relative h-60 w-full min-w-0 lg:col-span-5">
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              initialDimension={{ width: 320, height: 240 }}
            >
              {chartType === 'pie' ? (
                <PieChart>
                  <Pie
                    data={breakdown}
                    dataKey="total"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={2.5}
                    strokeWidth={0}
                  >
                    {breakdown.map((entry) => (
                      <Cell key={entry.category} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={
                      <CategoryTooltip displayCurrency={displayCurrency} />
                    }
                  />
                </PieChart>
              ) : (
                <BarChart
                  data={breakdown}
                  margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={gridStroke}
                  />
                  <XAxis
                    dataKey="category"
                    interval={0}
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
                        : 'rgba(15, 23, 42, 0.04)',
                    }}
                    content={
                      <CategoryTooltip displayCurrency={displayCurrency} />
                    }
                  />
                  <Bar dataKey="total" radius={[6, 6, 0, 0]} maxBarSize={28}>
                    {breakdown.map((entry) => (
                      <Cell key={entry.category} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
            {chartType === 'pie' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Spent
                </span>
                <span className="tabular-nums max-w-[96px] truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                  {formatMoney(total, displayCurrency, { compact: true })}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2.5 lg:col-span-7">
            {breakdown.map((item) => (
              <div key={item.category} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <CategoryIcon
                      category={item.category}
                      className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400"
                    />
                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {item.category}
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500">
                      ({item.count})
                    </span>
                  </div>
                  <div className="tabular-nums flex shrink-0 items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatMoney(item.total, displayCurrency)}
                    </span>
                    <span className="w-12 text-right text-xs font-medium text-slate-500 dark:text-slate-400">
                      {item.percentage.toFixed(1)}%
                    </span>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(item.percentage, 2)}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
