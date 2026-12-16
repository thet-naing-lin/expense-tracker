import { en } from './locales/en.js';
import { my } from './locales/my.js';
import { zh } from './locales/zh.js';

export const LANGUAGE_STORAGE_KEY = 'ledgerflow-language';

export const LANGUAGES = [
  { code: 'en', label: 'EN', nativeName: 'English', locale: 'en-US' },
  { code: 'my', label: 'MY', nativeName: 'မြန်မာ', locale: 'my-MM-u-nu-latn' },
  { code: 'zh', label: 'ZH', nativeName: '中文', locale: 'zh-CN' },
];

export const VALID_LANGUAGE_CODES = new Set(LANGUAGES.map((l) => l.code));

export function getLanguageMeta(code) {
  return LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
}

export function getInitialLanguage() {
  if (typeof window === 'undefined') return 'en';

  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (VALID_LANGUAGE_CODES.has(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }

  const navLang = String(window.navigator?.language || '').toLowerCase();
  if (navLang.startsWith('my')) return 'my';
  if (navLang.startsWith('zh')) return 'zh';
  return 'en';
}

export function applyLanguage(lang) {
  const safe = VALID_LANGUAGE_CODES.has(lang) ? lang : 'en';
  if (typeof document !== 'undefined') {
    document.documentElement.lang = safe;
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, safe);
    } catch {
      // Ignore storage errors
    }
  }
}

export const CATEGORY_TRANSLATIONS = {
  en: {
    Food: 'Food',
    Transport: 'Transport',
    Bills: 'Bills',
    Shopping: 'Shopping',
    Health: 'Health',
    Savings: 'Savings',
    Budget: 'Budget',
    Income: 'Income',
    Other: 'Other',
  },
  my: {
    Food: 'အစားအသောက်',
    Transport: 'သွားလာရေး',
    Bills: 'ဘေလ်များ',
    Shopping: 'ဈေးဝယ်',
    Health: 'ကျန်းမာရေး',
    Savings: 'စုငွေ',
    Budget: 'ဘတ်ဂျက်',
    Income: 'ဝင်ငွေ',
    Other: 'အခြား',
  },
  zh: {
    Food: '餐饮',
    Transport: '交通',
    Bills: '账单',
    Shopping: '购物',
    Health: '医疗健康',
    Savings: '储蓄',
    Budget: '预算',
    Income: '收入',
    Other: '其他',
  },
};

export const CURRENCY_NAME_TRANSLATIONS = {
  en: {
    MMK: 'Myanmar Kyat',
    USD: 'US Dollar',
    THB: 'Thai Baht',
    SGD: 'Singapore Dollar',
    TWD: 'New Taiwan Dollar',
  },
  my: {
    MMK: 'မြန်မာကျပ်',
    USD: 'အမေရိကန်ဒေါ်လာ',
    THB: 'ထိုင်းဘတ်',
    SGD: 'စင်ကာပူဒေါ်လာ',
    TWD: 'ထိုင်ဝမ်ဒေါ်လာ',
  },
  zh: {
    MMK: '缅甸元',
    USD: '美元',
    THB: '泰铢',
    SGD: '新加坡元',
    TWD: '新台币',
  },
};

export const TRANSLATIONS = {
  en,
  my,
  zh,
};
