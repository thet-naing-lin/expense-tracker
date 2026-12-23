import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Globe,
  Loader2,
  Monitor,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getChartThemeColors } from '../lib/theme.js';
import {
  fetchUsageEvents,
  summarizeUsageEvents,
} from '../lib/usageStats.js';
import { ModalShell } from './ModalShell.jsx';

const RANGE_OPTIONS = [
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: 'all', label: 'All time' },
];

function RankedBarList({
  title,
  icon: Icon,
  items,
  labelKey = 'path',
  valueKey = 'count',
  secondaryKey = null,
  barClassName = 'bg-emerald-600/15 dark:bg-emerald-500/20',
  emptyText = 'No data yet',
  className = '',
}) {
  const maxVal = items.reduce(
    (max, item) => Math.max(max, item[valueKey] || 0),
    0
  );

  return (
    <section
      className={`rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40 ${className}`}
    >
      <div className="mb-2.5 flex items-center gap-1.5">
        {Icon && (
          <Icon
            className="h-3.5 w-3.5 shrink-0 text-slate-400"
            aria-hidden="true"
          />
        )}
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {title}
        </h3>
      </div>

      {items.length === 0 ? (
        <p className="py-3 text-xs text-slate-400 dark:text-slate-500">
          {emptyText}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {items.map((item) => {
            const label = item[labelKey];
            const val = item[valueKey] || 0;
            const pct =
              maxVal > 0 ? Math.max(4, Math.round((val / maxVal) * 100)) : 0;
            return (
              <li
                key={label}
                className="relative overflow-hidden rounded-lg px-2 py-1.5 text-xs"
              >
                <div
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 rounded-lg ${barClassName}`}
                  style={{ width: `${pct}%` }}
                />
                <div className="relative flex min-w-0 items-center justify-between gap-2.5">
                  <span
                    className="min-w-0 truncate font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200"
                    title={item.title || label}
                  >
                    {label}
                  </span>
                  <span className="shrink-0 whitespace-nowrap tabular-nums text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                    {val}
                    {secondaryKey && item[secondaryKey] !== undefined && (
                      <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                        ({item[secondaryKey]}s)
                      </span>
                    )}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function DailyActivityTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-[4px] border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900">
      <p className="font-bold text-slate-900 dark:text-slate-100">
        {row.day || label}
      </p>
      <div className="mt-1 space-y-0.5 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-emerald-700 dark:text-emerald-400">
            Sessions
          </span>
          <span className="font-bold text-slate-900 dark:text-slate-100">
            {row.sessions}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-orange-700 dark:text-orange-400">
            Pageviews
          </span>
          <span className="font-bold text-slate-900 dark:text-slate-100">
            {row.pageviews}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500 dark:text-slate-400">Events</span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {row.events}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Private admin-only Usage Analytics dashboard modal backed by Supabase RLS.
 */
export function UsageAnalyticsModal({ isOpen, isDark = false, onClose }) {
  const [range, setRange] = useState('30d');
  const [includeDemo, setIncludeDemo] = useState(false);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async (selectedRange) => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchUsageEvents({ range: selectedRange });
      setRows(data);
    } catch (err) {
      setError(
        err?.code === '42P01' || err?.code === 'PGRST205'
          ? 'The usage_events table has not been created in Supabase yet.'
          : err?.message || 'Could not load usage analytics.'
      );
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    loadData(range);
  }, [isOpen, range, loadData]);

  const summary = useMemo(
    () => summarizeUsageEvents(rows, { range, includeDemo }),
    [rows, range, includeDemo]
  );

  const { gridStroke, tickColor } = getChartThemeColors(isDark);
  const pageviewFill = isDark ? '#d9824f' : '#b45a28';
  const sessionFill = isDark ? '#5fa37d' : '#2f6f4e';

  return (
    <ModalShell
      isOpen={isOpen}
      labelledBy="usage-analytics-modal-title"
      onClose={onClose}
      maxWidthClass="sm:max-w-2xl lg:max-w-3xl xl:max-w-4xl"
    >
      {/* Header */}
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-emerald-600/25 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-950/60 dark:text-emerald-400">
            <BarChart3 className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="usage-analytics-modal-title"
              className="truncate text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100"
            >
              Usage Analytics
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Private anonymous stats · visible only to your account
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="shrink-0 rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:focus-visible:ring-emerald-400/60"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Controls: stacked cleanly on mobile, inline on tablet+ */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 sm:inline-flex sm:w-auto dark:bg-slate-800"
          role="group"
          aria-label="Date range"
        >
          {RANGE_OPTIONS.map((opt) => {
            const active = range === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setRange(opt.id)}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 sm:min-h-[32px] dark:focus-visible:ring-emerald-400/60 ${
                  active
                    ? 'bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100 sm:min-h-[36px] dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800">
            <input
              type="checkbox"
              checked={includeDemo}
              onChange={(e) => setIncludeDemo(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-emerald-600"
            />
            <span className="whitespace-nowrap">
              Include Demo ({summary.totals.demoEvents})
            </span>
          </label>

          <button
            type="button"
            onClick={() => loadData(range)}
            disabled={loading}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 disabled:opacity-60 sm:min-h-[36px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-emerald-400/60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Body */}
      {error ? (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      ) : loading && rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2.5 py-14 text-xs font-medium text-slate-500 dark:text-slate-400">
          <Loader2
            className="h-5 w-5 animate-spin text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
          <span>Loading usage analytics…</span>
        </div>
      ) : (
        <div className="mt-4 space-y-3.5 sm:space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5">
            {[
              { label: 'Sessions', value: summary.totals.sessions },
              { label: 'Pageviews', value: summary.totals.pageviews },
              { label: 'Events', value: summary.totals.events },
              {
                label: 'Real / Demo',
                value: `${summary.totals.realEvents} / ${summary.totals.demoEvents}`,
                compact: true,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="min-w-0 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </p>
                <p
                  className={`mt-0.5 truncate font-bold tabular-nums text-slate-900 dark:text-slate-100 ${
                    kpi.compact ? 'text-base sm:text-lg' : 'text-lg'
                  }`}
                >
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          {summary.totals.truncated && (
            <p className="text-[11px] text-amber-700 dark:text-amber-400">
              Showing the latest 5,000 events for this range.
            </p>
          )}

          {/* Daily Activity Chart */}
          <section className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-800/30">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Activity
                  className="h-3.5 w-3.5 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Daily Activity
                </h3>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block h-2 w-2 rounded-[2px]"
                    style={{ backgroundColor: sessionFill }}
                  />
                  Sessions
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block h-2 w-2 rounded-[2px]"
                    style={{ backgroundColor: pageviewFill }}
                  />
                  Pageviews
                </span>
              </div>
            </div>

            {summary.daily.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">
                No activity recorded in this period yet.
              </p>
            ) : (
              <div className="h-44 w-full min-w-0 sm:h-52 lg:h-56">
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                  minWidth={0}
                  initialDimension={{ width: 320, height: 192 }}
                >
                  <BarChart
                    data={summary.daily}
                    margin={{ top: 6, right: 6, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={gridStroke}
                    />
                    <XAxis
                      dataKey="label"
                      interval="preserveStartEnd"
                      minTickGap={14}
                      tick={{ fontSize: 11, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      width={28}
                      tick={{ fontSize: 11, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{
                        fill: isDark
                          ? 'rgba(148, 163, 184, 0.08)'
                          : 'rgba(34, 27, 18, 0.05)',
                      }}
                      content={<DailyActivityTooltip />}
                    />
                    <Bar
                      dataKey="sessions"
                      fill={sessionFill}
                      radius={[3, 3, 0, 0]}
                      maxBarSize={18}
                    />
                    <Bar
                      dataKey="pageviews"
                      fill={pageviewFill}
                      radius={[3, 3, 0, 0]}
                      maxBarSize={18}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Breakdowns: 1 col mobile, 2 cols tablet+ */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <RankedBarList
              title="Pages / Tabs"
              icon={BarChart3}
              items={summary.pages}
              labelKey="path"
              valueKey="count"
              secondaryKey="sessions"
              barClassName="bg-emerald-600/15 dark:bg-emerald-500/20"
            />
            <RankedBarList
              title="Feature Events"
              icon={Activity}
              items={summary.events}
              labelKey="path"
              valueKey="count"
              secondaryKey="sessions"
              barClassName="bg-orange-600/15 dark:bg-orange-500/20"
            />
          </div>

          {/* 1 col mobile, 2 cols tablet (referrers spans cleanly), 3 cols laptop+ */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <RankedBarList
              title="Devices"
              icon={Monitor}
              items={summary.devices}
              labelKey="label"
              valueKey="sessions"
              barClassName="bg-sky-600/15 dark:bg-sky-500/20"
            />
            <RankedBarList
              title="Languages"
              icon={Globe}
              items={summary.languages}
              labelKey="label"
              valueKey="sessions"
              barClassName="bg-violet-600/15 dark:bg-violet-500/20"
            />
            <RankedBarList
              title="Referrers"
              icon={Globe}
              items={summary.referrers}
              labelKey="label"
              valueKey="sessions"
              barClassName="bg-slate-500/15 dark:bg-slate-400/20"
              emptyText="Direct visits only"
              className="sm:col-span-2 lg:col-span-1"
            />
          </div>
        </div>
      )}
    </ModalShell>
  );
}
