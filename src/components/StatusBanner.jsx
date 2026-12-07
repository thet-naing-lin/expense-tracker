const TONE_CLASSES = {
  amber: {
    container:
      'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-100',
    icon: 'text-amber-600 dark:text-amber-400',
  },
  rose: {
    container:
      'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-100',
    icon: 'text-rose-600 dark:text-rose-400',
  },
};

/**
 * Responsive status/warning banner that aligns its icon with multi-line copy
 * on mobile while placing badges or action buttons cleanly inline on larger screens.
 */
export function StatusBanner({
  tone = 'amber',
  icon: Icon,
  action = null,
  boldMessage = true,
  children,
}) {
  const styles = TONE_CLASSES[tone] || TONE_CLASSES.amber;

  return (
    <div
      className={`flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs sm:items-center sm:px-4 sm:py-2.5 ${styles.container}`}
    >
      {Icon && (
        <Icon
          className={`mt-0.5 h-4 w-4 shrink-0 sm:mt-0 ${styles.icon}`}
          aria-hidden="true"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div
          className={`min-w-0 leading-relaxed ${boldMessage ? 'font-medium' : ''}`}
        >
          {children}
        </div>
        {action}
      </div>
    </div>
  );
}
