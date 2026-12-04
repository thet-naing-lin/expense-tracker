import { ChevronDown } from 'lucide-react';

/**
 * Styled pill wrapper over a transparent native <select> so icons, label text,
 * and chevron align cleanly with zero native dropdown arrows across webviews.
 */
export function PillSelect({
  id,
  ariaLabel,
  value,
  displayText,
  onChange,
  disabled = false,
  icon: Icon,
  variant = 'soft',
  className = '',
  textClassName = 'text-xs font-semibold text-slate-700 dark:text-slate-200',
  children,
}) {
  const surfaceClasses =
    variant === 'pill'
      ? `border border-slate-200 bg-white shadow-xs dark:border-slate-700 dark:bg-slate-800 ${
          disabled
            ? 'cursor-not-allowed opacity-60'
            : 'hover:border-slate-300 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-slate-700'
        }`
      : `bg-slate-100/90 dark:bg-slate-800/90 ${
          disabled
            ? 'cursor-not-allowed opacity-60'
            : 'hover:bg-slate-200/75 dark:hover:bg-slate-700/80'
        }`;

  return (
    <div
      className={`relative inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 transition focus-within:ring-2 focus-within:ring-slate-900/15 dark:focus-within:ring-emerald-500/30 ${surfaceClasses} ${className}`}
    >
      {Icon && (
        <Icon
          className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400"
          aria-hidden="true"
        />
      )}
      <span className={`leading-none whitespace-nowrap ${textClassName}`} aria-hidden="true">
        {displayText}
      </span>
      <ChevronDown
        className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500"
        aria-hidden="true"
      />
      <select
        id={id}
        aria-label={ariaLabel}
        disabled={disabled}
        value={value}
        onChange={onChange}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      >
        {children}
      </select>
    </div>
  );
}
