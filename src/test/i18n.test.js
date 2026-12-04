import { describe, expect, it } from 'vitest';
import {
  CATEGORY_TRANSLATIONS,
  CURRENCY_NAME_TRANSLATIONS,
  TRANSLATIONS,
} from '../lib/i18n.js';

describe('i18n translation dictionaries', () => {
  it('defines matching translation keys across English, Burmese, and Chinese', () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const myKeys = Object.keys(TRANSLATIONS.my).sort();
    const zhKeys = Object.keys(TRANSLATIONS.zh).sort();

    expect(myKeys).toEqual(enKeys);
    expect(zhKeys).toEqual(enKeys);
  });

  it('defines all built-in categories and currency names across all 3 languages', () => {
    const enCats = Object.keys(CATEGORY_TRANSLATIONS.en).sort();
    expect(Object.keys(CATEGORY_TRANSLATIONS.my).sort()).toEqual(enCats);
    expect(Object.keys(CATEGORY_TRANSLATIONS.zh).sort()).toEqual(enCats);

    const enCurs = Object.keys(CURRENCY_NAME_TRANSLATIONS.en).sort();
    expect(Object.keys(CURRENCY_NAME_TRANSLATIONS.my).sort()).toEqual(enCurs);
    expect(Object.keys(CURRENCY_NAME_TRANSLATIONS.zh).sort()).toEqual(enCurs);
  });
});
