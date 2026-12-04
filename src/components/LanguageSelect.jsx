import { Languages } from 'lucide-react';
import { getLanguageMeta, LANGUAGES } from '../lib/i18n.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { PillSelect } from './PillSelect.jsx';

export function LanguageSelect({ variant = 'soft', className = '' }) {
  const { language, setLanguage, t } = useI18n();
  const activeMeta = getLanguageMeta(language);

  return (
    <PillSelect
      ariaLabel={t('languageLabel')}
      value={language}
      displayText={activeMeta.nativeName}
      onChange={(e) => setLanguage(e.target.value)}
      icon={Languages}
      variant={variant}
      className={className}
    >
      {LANGUAGES.map((lang) => (
        <option key={lang.code} value={lang.code}>
          {lang.nativeName}
        </option>
      ))}
    </PillSelect>
  );
}
