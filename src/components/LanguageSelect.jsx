import { Languages } from 'lucide-react';
import { LANGUAGES } from '../lib/i18n.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { CustomSelect } from './CustomSelect.jsx';

export function LanguageSelect({ variant = 'soft', className = '' }) {
  const { language, setLanguage, t } = useI18n();

  return (
    <CustomSelect
      ariaLabel={t('languageLabel')}
      value={language}
      onChange={setLanguage}
      icon={Languages}
      variant={variant}
      size="sm"
      align="right"
      minMenuWidth={148}
      textClassName="text-xs font-semibold"
      className={className}
      options={LANGUAGES.map((lang) => ({
        value: lang.code,
        label: lang.nativeName,
      }))}
    />
  );
}
