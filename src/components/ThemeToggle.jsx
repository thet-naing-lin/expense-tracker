import { Moon, Sun } from 'lucide-react';
import { useI18n } from '../lib/I18nContext.jsx';
import { Tooltip } from './Tooltip.jsx';

export function ThemeToggle({
  theme,
  onToggle,
  variant = 'pill',
  className = '',
}) {
  const { t } = useI18n();
  const isDark = theme === 'dark';

  const variantClasses =
    variant === 'ghost'
      ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
      : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-white';

  const label = isDark ? t('switchToLightMode') : t('switchToDarkMode');

  return (
    <Tooltip content={label} placement="bottom">
      <button
        type="button"
        onClick={onToggle}
        aria-label={label}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-xl transition ${variantClasses} ${className}`}
      >
        {isDark ? (
          <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </Tooltip>
  );
}
