import { Languages } from 'lucide-react';
import { LANGUAGES } from '../lib/i18n.js';
import { useI18n } from '../lib/I18nContext.jsx';

export function LanguageSelect({ className = '', compact = false }) {
  const { language, setLanguage, t } = useI18n();

  return (
    <div className={`relative flex items-center ${className}`}>
      <Languages
        className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-500 sm:left-2.5 dark:text-slate-400"
        aria-hidden="true"
      />
      <select
        aria-label={t('languageLabel')}
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        className={`h-8 cursor-pointer rounded-xl border border-slate-200 bg-slate-50 py-0 pr-1.5 pl-6.5 text-xs leading-8 font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-white focus:border-slate-900 focus:outline-none sm:h-9 sm:pr-2.5 sm:pl-7.5 sm:leading-9 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:focus:border-emerald-500 ${
          compact ? '' : 'sm:text-sm'
        }`}
      >
        {LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.nativeName}
          </option>
        ))}
      </select>
    </div>
  );
}
