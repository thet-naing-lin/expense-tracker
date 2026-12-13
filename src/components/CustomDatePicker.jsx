import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  addDaysToLocalDate,
  formatExpenseDate,
  getTodayLocalDate,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { FloatingPopover } from './FloatingPopover.jsx';

function parseDateParts(dateStr) {
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [year, month, day] = dateStr.split('-').map(Number);
    if (year && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, monthIndex: month - 1, day };
    }
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    monthIndex: now.getMonth(),
    day: now.getDate(),
  };
}

function addMonthsClamped(dateStr, deltaMonths) {
  const { year, monthIndex, day } = parseDateParts(dateStr);
  const targetFirst = new Date(year, monthIndex + deltaMonths, 1);
  const maxDay = new Date(
    targetFirst.getFullYear(),
    targetFirst.getMonth() + 1,
    0
  ).getDate();
  return getTodayLocalDate(
    new Date(
      targetFirst.getFullYear(),
      targetFirst.getMonth(),
      Math.min(day, maxDay)
    )
  );
}

function buildCalendarGrid(year, monthIndex) {
  const firstDayOfWeek = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((firstDayOfWeek + daysInMonth) / 7) * 7;

  const cells = [];
  for (let i = 0; i < totalCells; i += 1) {
    const dayOffset = i - firstDayOfWeek + 1;
    const cellDate = new Date(year, monthIndex, dayOffset);
    cells.push({
      dateStr: getTodayLocalDate(cellDate),
      dayNumber: cellDate.getDate(),
      dayOfWeek: cellDate.getDay(),
      inCurrentMonth: cellDate.getMonth() === monthIndex,
    });
  }
  return cells;
}

/**
 * Custom accessible date picker popover matching CustomSelect styling across
 * light and dark modes (replacing browser-default `<input type="date">` popups).
 */
export function CustomDatePicker({
  id,
  ariaLabel,
  value,
  onChange,
  disabled = false,
  align = 'right',
  size = 'lg',
  placeholder = '',
  allowClear = false,
  clearLabel = '',
  defaultViewMonth = '',
  className = '',
}) {
  const { t, locale } = useI18n();
  const generatedId = useId();
  const popoverId = `${id || generatedId}-calendar`;
  const triggerRef = useRef(null);
  const dayButtonRefs = useRef({});
  const shouldFocusDayRef = useRef(false);

  const [open, setOpen] = useState(false);
  const fallbackMonthValue =
    !value && typeof defaultViewMonth === 'string' && /^\d{4}-\d{2}$/.test(defaultViewMonth)
      ? `${defaultViewMonth}-01`
      : '';
  const initial = parseDateParts(value || fallbackMonthValue);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.monthIndex);
  const [focusedDate, setFocusedDate] = useState(
    () => value || fallbackMonthValue || getTodayLocalDate()
  );

  useEffect(() => {
    if (!open) {
      shouldFocusDayRef.current = false;
      return;
    }
    const targetDate = value || fallbackMonthValue || getTodayLocalDate();
    const parts = parseDateParts(targetDate);
    setViewYear(parts.year);
    setViewMonth(parts.monthIndex);
    setFocusedDate(
      getTodayLocalDate(new Date(parts.year, parts.monthIndex, parts.day))
    );
    shouldFocusDayRef.current = true;
  }, [open, value, fallbackMonthValue]);

  useEffect(() => {
    if (!open || !shouldFocusDayRef.current) return;
    const btn = dayButtonRefs.current[focusedDate];
    if (btn) {
      shouldFocusDayRef.current = false;
      btn.focus();
    }
  }, [open, focusedDate, viewYear, viewMonth]);

  const handleClose = useCallback(() => setOpen(false), []);

  const todayStr = getTodayLocalDate();
  const weekdayLabels = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
    // Dec 6, 2026 is Sunday (day 0)
    return Array.from({ length: 7 }, (_, i) =>
      fmt.format(new Date(2026, 11, 6 + i))
    );
  }, [locale]);

  const monthHeaderLabel = useMemo(() => {
    return new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
    }).format(new Date(viewYear, viewMonth, 1));
  }, [locale, viewYear, viewMonth]);

  const weeks = useMemo(() => {
    const cells = buildCalendarGrid(viewYear, viewMonth);
    const rows = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  }, [viewYear, viewMonth]);

  function shiftMonth(delta) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setFocusedDate((prev) => addMonthsClamped(prev, delta));
  }

  function moveFocusedDate(nextDateStr) {
    const parts = parseDateParts(nextDateStr);
    shouldFocusDayRef.current = true;
    setFocusedDate(nextDateStr);
    if (parts.year !== viewYear || parts.monthIndex !== viewMonth) {
      setViewYear(parts.year);
      setViewMonth(parts.monthIndex);
    }
  }

  function handleDayKeyDown(e, cell) {
    let nextDateStr = null;

    if (e.key === 'ArrowLeft') {
      nextDateStr = addDaysToLocalDate(cell.dateStr, -1);
    } else if (e.key === 'ArrowRight') {
      nextDateStr = addDaysToLocalDate(cell.dateStr, 1);
    } else if (e.key === 'ArrowUp') {
      nextDateStr = addDaysToLocalDate(cell.dateStr, -7);
    } else if (e.key === 'ArrowDown') {
      nextDateStr = addDaysToLocalDate(cell.dateStr, 7);
    } else if (e.key === 'Home') {
      nextDateStr = addDaysToLocalDate(cell.dateStr, -cell.dayOfWeek);
    } else if (e.key === 'End') {
      nextDateStr = addDaysToLocalDate(cell.dateStr, 6 - cell.dayOfWeek);
    } else if (e.key === 'PageUp') {
      nextDateStr = addMonthsClamped(cell.dateStr, -1);
    } else if (e.key === 'PageDown') {
      nextDateStr = addMonthsClamped(cell.dateStr, 1);
    }

    if (nextDateStr) {
      e.preventDefault();
      moveFocusedDate(nextDateStr);
    }
  }

  function handlePopoverKeyDown(e) {
    if (e.key !== 'Tab') return;
    const dialogEl = e.currentTarget.closest('[role="dialog"]');
    if (!dialogEl) return;
    const focusables = Array.from(
      dialogEl.querySelectorAll('button:not([disabled])')
    ).filter((el) => el.tabIndex >= 0);
    if (focusables.length === 0) return;

    const currentIdx = focusables.indexOf(document.activeElement);
    e.preventDefault();
    if (e.shiftKey) {
      const prevIdx = currentIdx <= 0 ? focusables.length - 1 : currentIdx - 1;
      focusables[prevIdx]?.focus();
    } else {
      const nextIdx =
        currentIdx === -1 || currentIdx >= focusables.length - 1
          ? 0
          : currentIdx + 1;
      focusables[nextIdx]?.focus();
    }
  }

  function handleSelectDate(dateStr) {
    setOpen(false);
    if (dateStr !== value) {
      onChange(dateStr);
    }
    triggerRef.current?.focus();
  }

  const displayLabel = value
    ? formatExpenseDate(value, locale)
    : placeholder || t('selectDateLabel');

  const sizeClasses = size === 'md' ? 'h-10 px-3' : 'h-11 px-3.5';

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        onKeyDown={(e) => {
          if (!disabled && !open && e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`inline-flex ${sizeClasses} w-full items-center justify-between gap-2 rounded-xl border text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 focus-visible:ring-offset-1 dark:focus-visible:ring-emerald-400/60 dark:focus-visible:ring-offset-slate-900 ${
          disabled
            ? 'cursor-not-allowed opacity-60'
            : 'cursor-pointer hover:border-slate-300 dark:hover:border-slate-600'
        } ${
          open
            ? 'border-slate-900 bg-white text-slate-900 dark:border-emerald-500 dark:bg-slate-800 dark:text-slate-100'
            : 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
        } ${className}`}
      >
        <span className="truncate">{displayLabel}</span>
        <Calendar
          className={`h-4 w-4 shrink-0 transition ${
            open
              ? 'text-slate-900 dark:text-emerald-400'
              : 'text-slate-400 dark:text-slate-400'
          }`}
          aria-hidden="true"
        />
      </button>

      <FloatingPopover
        open={open}
        triggerRef={triggerRef}
        onClose={handleClose}
        closeOnTab={false}
        align={align}
        minWidth={284}
        maxWidth={304}
        estimatedHeight={340}
        id={popoverId}
        role="dialog"
        ariaLabel={t('selectDateLabel')}
        className="p-3"
      >
        <div onKeyDown={handlePopoverKeyDown}>
          {/* Month Navigation */}
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label={t('prevMonthLabel')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white dark:focus-visible:ring-emerald-400/60"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {monthHeaderLabel}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label={t('nextMonthLabel')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white dark:focus-visible:ring-emerald-400/60"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Weekday Header */}
          <div
            className="mb-1 grid grid-cols-7 gap-1 text-center"
            aria-hidden="true"
          >
            {weekdayLabels.map((label, idx) => (
              <span
                key={idx}
                className="py-1 text-[11px] font-semibold uppercase text-slate-400 dark:text-slate-500"
              >
                {label}
              </span>
            ))}
          </div>

          {/* Day Grid */}
          <div
            className="space-y-1"
            role="grid"
            aria-label={monthHeaderLabel}
          >
            {weeks.map((week, weekIdx) => (
              <div key={weekIdx} role="row" className="grid grid-cols-7 gap-1">
                {week.map((cell) => {
                  const isSelected = cell.dateStr === value;
                  const isToday = cell.dateStr === todayStr;
                  const isFocused = cell.dateStr === focusedDate;

                  return (
                    <button
                      key={cell.dateStr}
                      ref={(el) => {
                        if (el) {
                          dayButtonRefs.current[cell.dateStr] = el;
                        } else {
                          delete dayButtonRefs.current[cell.dateStr];
                        }
                      }}
                      type="button"
                      role="gridcell"
                      tabIndex={isFocused ? 0 : -1}
                      aria-selected={isSelected}
                      aria-current={isToday ? 'date' : undefined}
                      aria-label={formatExpenseDate(cell.dateStr, locale)}
                      onClick={() => handleSelectDate(cell.dateStr)}
                      onKeyDown={(e) => handleDayKeyDown(e, cell)}
                      className={`tabular-nums flex h-8 w-full items-center justify-center rounded-lg text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40 dark:focus-visible:ring-emerald-400/70 ${
                        isSelected
                          ? 'bg-slate-900 font-bold text-white shadow-xs dark:bg-emerald-500 dark:text-slate-950'
                          : isToday
                            ? 'font-bold text-slate-900 ring-1 ring-slate-900/30 hover:bg-slate-100 dark:text-emerald-300 dark:ring-emerald-400/50 dark:hover:bg-slate-800'
                            : cell.inCurrentMonth
                              ? 'font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white'
                              : 'text-slate-400 hover:bg-slate-100 dark:text-slate-600 dark:hover:bg-slate-800'
                      }`}
                    >
                      {cell.dayNumber}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Quick Footer */}
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
            <button
              type="button"
              onClick={() => handleSelectDate(todayStr)}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-emerald-400 dark:hover:bg-slate-800 dark:hover:text-emerald-300 dark:focus-visible:ring-emerald-400/60"
            >
              {t('todayBtn')}
            </button>
            {allowClear && value ? (
              <button
                type="button"
                onClick={() => handleSelectDate('')}
                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white dark:focus-visible:ring-emerald-400/60"
              >
                {clearLabel || t('allDays')}
              </button>
            ) : (
              <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {formatExpenseDate(todayStr, locale)}
              </span>
            )}
          </div>
        </div>
      </FloatingPopover>
    </>
  );
}
