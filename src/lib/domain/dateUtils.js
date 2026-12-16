/**
 * Returns today's date as YYYY-MM-DD in the user's local timezone.
 */
export function getTodayLocalDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns the current year-month as YYYY-MM in the user's local timezone.
 */
export function getCurrentYearMonth(date = new Date()) {
  return getTodayLocalDate(date).slice(0, 7);
}

/**
 * Formats 'YYYY-MM' into a human-friendly month label like 'December 2026'.
 */
export function formatMonthLabel(yearMonth, { short = false, locale = 'en-US' } = {}) {
  if (!yearMonth || yearMonth === 'ALL') return 'All Months';
  const [year, month] = yearMonth.split('-').map(Number);
  if (!year || !month) return yearMonth;
  const d = new Date(year, month - 1, 1);
  return new Intl.DateTimeFormat(locale, {
    month: short ? 'short' : 'long',
    year: short ? '2-digit' : 'numeric',
  }).format(d);
}

/**
 * Formats 'YYYY-MM-DD' into a clean readable date without UTC timezone shift.
 */
export function formatExpenseDate(dateStr, locale = 'en-US') {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const d = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

/**
 * Formats 'YYYY-MM-DD' with weekday (e.g., 'Thu, Dec 3, 2026') without UTC shift.
 */
export function formatDailyHeadingDate(dateStr, locale = 'en-US') {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const d = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

/**
 * Returns sorted (newest-first) unique YYYY-MM values across expenses plus current month.
 */
export function getAvailableMonths(
  expenses,
  currentMonth = getCurrentYearMonth(),
  incomes = [],
  budgetEntries = []
) {
  const months = new Set([currentMonth]);
  for (const exp of expenses) {
    if (exp?.expense_date && exp.expense_date.length >= 7) {
      months.add(exp.expense_date.slice(0, 7));
    }
  }
  for (const inc of incomes) {
    if (inc?.income_date && inc.income_date.length >= 7) {
      months.add(inc.income_date.slice(0, 7));
    }
  }
  for (const entry of budgetEntries) {
    if (entry?.entry_date && entry.entry_date.length >= 7) {
      months.add(entry.entry_date.slice(0, 7));
    }
  }
  return Array.from(months).sort((a, b) => b.localeCompare(a));
}

/**
 * Adds (or subtracts) calendar days from a YYYY-MM-DD date string in local time.
 */
export function addDaysToLocalDate(dateStr, deltaDays) {
  const [y, m, d] = String(dateStr || '').split('-').map(Number);
  if (!y || !m || !d) return getTodayLocalDate();
  return getTodayLocalDate(new Date(y, m - 1, d + deltaDays));
}

/**
 * Returns whole calendar day difference (endStr - startStr) safe across DST.
 */
export function diffLocalDays(startStr, endStr) {
  const [sy, sm, sd] = String(startStr || '').split('-').map(Number);
  const [ey, em, ed] = String(endStr || '').split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return 0;
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((endUtc - startUtc) / 86400000);
}

/**
 * Formats a short date range such as "Dec 1 – Dec 14".
 */
export function formatDateRangeLabel(startStr, endStr, locale = 'en-US') {
  const fmt = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' });
  const parse = (s) => {
    const [y, m, d] = String(s || '').split('-').map(Number);
    return y && m && d ? new Date(y, m - 1, d) : null;
  };
  const sObj = parse(startStr);
  const eObj = parse(endStr);
  if (!sObj || !eObj) return `${startStr} – ${endStr}`;
  return `${fmt.format(sObj)} – ${fmt.format(eObj)}`;
}
