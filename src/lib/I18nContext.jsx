import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  applyLanguage,
  CATEGORY_TRANSLATIONS,
  CURRENCY_NAME_TRANSLATIONS,
  getInitialLanguage,
  getLanguageMeta,
  TRANSLATIONS,
  VALID_LANGUAGE_CODES,
} from './i18n.js';
import { trackEvent } from './usageTracker.js';

function createTranslator(language) {
  const dict = TRANSLATIONS[language] || TRANSLATIONS.en;
  const fallback = TRANSLATIONS.en;
  const catMap = CATEGORY_TRANSLATIONS[language] || CATEGORY_TRANSLATIONS.en;
  const curMap =
    CURRENCY_NAME_TRANSLATIONS[language] || CURRENCY_NAME_TRANSLATIONS.en;
  const meta = getLanguageMeta(language);

  function t(key, vars) {
    const entry = dict[key] ?? fallback[key];
    if (typeof entry === 'function') {
      return entry(vars || {});
    }
    return entry ?? key;
  }

  function tc(categoryName) {
    return catMap[categoryName] || categoryName;
  }

  function tCurrency(currencyCode, fallbackName) {
    return curMap[currencyCode] || fallbackName || currencyCode;
  }

  return {
    language,
    locale: meta.locale,
    t,
    tc,
    tCurrency,
  };
}

const defaultHelpers = createTranslator('en');

const I18nContext = createContext({
  ...defaultHelpers,
  setLanguage: () => {},
});

export function I18nProvider({ children }) {
  const [language, setLanguageState] = useState(getInitialLanguage);

  useEffect(() => {
    applyLanguage(language);
  }, [language]);

  const setLanguage = useCallback((nextLang) => {
    if (VALID_LANGUAGE_CODES.has(nextLang)) {
      setLanguageState((prev) => {
        if (prev !== nextLang) {
          trackEvent(`lang/${nextLang}`, `Language: ${nextLang}`);
        }
        return nextLang;
      });
    }
  }, []);

  const translator = useMemo(() => createTranslator(language), [language]);

  const value = useMemo(
    () => ({
      ...translator,
      setLanguage,
    }),
    [translator, setLanguage]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
