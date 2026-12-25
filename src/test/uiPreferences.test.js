import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ADVANCED_MODULES,
  DEFAULT_SIMPLE_MODULES,
  DEMO_UI_PREFERENCES_KEY,
  UI_PREFERENCES_STORAGE_PREFIX,
  applyModePreset,
  deriveModeFromModules,
  detectInitialUiPreferences,
  getModuleRecordCounts,
  normalizeUiPreferences,
  persistUiPreferencesToServer,
  readLocalUiPreferences,
  readMetadataUiPreferences,
  writeLocalUiPreferences,
} from '../lib/uiPreferences.js';

describe('uiPreferences', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('derives simple, advanced, and custom modes from module flags', () => {
    expect(deriveModeFromModules(DEFAULT_SIMPLE_MODULES)).toBe('simple');
    expect(deriveModeFromModules(DEFAULT_ADVANCED_MODULES)).toBe('advanced');
    expect(
      deriveModeFromModules({ ...DEFAULT_SIMPLE_MODULES, gold: true })
    ).toBe('custom');
  });

  it('applies presets cleanly', () => {
    const simple = applyModePreset('simple');
    expect(simple.mode).toBe('simple');
    expect(simple.modules).toEqual(DEFAULT_SIMPLE_MODULES);

    const advanced = applyModePreset('advanced');
    expect(advanced.mode).toBe('advanced');
    expect(advanced.modules).toEqual(DEFAULT_ADVANCED_MODULES);
  });

  it('normalizes missing or corrupted values safely to simple mode', () => {
    expect(normalizeUiPreferences(null)).toEqual({
      mode: 'simple',
      modules: DEFAULT_SIMPLE_MODULES,
    });
    expect(normalizeUiPreferences({ mode: 'advanced' })).toEqual({
      mode: 'advanced',
      modules: DEFAULT_ADVANCED_MODULES,
    });
    expect(
      normalizeUiPreferences({ modules: { gold: 1, income: false } })
    ).toEqual({
      mode: 'custom',
      modules: {
        income: false,
        gold: true,
        advancedBudget: false,
        savingsPots: false,
        multiCurrency: false,
      },
    });
  });

  it('auto-detects simple mode for empty workspaces', () => {
    expect(detectInitialUiPreferences({})).toEqual({
      mode: 'simple',
      modules: DEFAULT_SIMPLE_MODULES,
    });
  });

  it('auto-detects active modules for existing users so nothing disappears', () => {
    const detected = detectInitialUiPreferences({
      displayCurrency: 'USD',
      expenses: [{ currency: 'MMK', category: 'Food' }],
      incomes: [{ id: 'inc-1' }],
      goldTransactions: [{ id: 'gold-1' }],
      savingsGoals: [],
      spendingBudgetConfig: { period_type: 'monthly', history: [] },
    });

    expect(detected.mode).toBe('custom');
    expect(detected.modules).toEqual({
      income: true,
      gold: true,
      advancedBudget: false,
      savingsPots: false,
      multiCurrency: true,
    });
  });

  it('detects advancedBudget and savingsPots from config and extra savings', () => {
    const detected = detectInitialUiPreferences({
      displayCurrency: 'MMK',
      expenses: [{ currency: 'MMK', category: 'Savings', savings_source: 'extra' }],
      spendingBudgetConfig: { period_type: 'ongoing', history: [{ id: 'c1' }] },
    });

    expect(detected.modules.advancedBudget).toBe(true);
    expect(detected.modules.savingsPots).toBe(true);
    expect(detected.modules.income).toBe(false);
    expect(detected.modules.gold).toBe(false);
    expect(detected.modules.multiCurrency).toBe(false);
  });

  it('persists and reads localStorage per user and for demo mode', () => {
    const prefs = {
      mode: 'custom',
      modules: { ...DEFAULT_SIMPLE_MODULES, income: true },
    };
    writeLocalUiPreferences('user-1', prefs, false);
    expect(window.localStorage.getItem(`${UI_PREFERENCES_STORAGE_PREFIX}user-1`)).toBeTruthy();
    expect(readLocalUiPreferences('user-1', false)).toEqual(prefs);
    expect(readLocalUiPreferences('user-2', false)).toBeNull();

    writeLocalUiPreferences(null, applyModePreset('advanced'), true);
    expect(window.localStorage.getItem(DEMO_UI_PREFERENCES_KEY)).toBeTruthy();
    expect(readLocalUiPreferences(null, true).mode).toBe('advanced');
  });

  it('handles malformed JSON in localStorage gracefully', () => {
    window.localStorage.setItem(`${UI_PREFERENCES_STORAGE_PREFIX}bad`, '{oops');
    expect(readLocalUiPreferences('bad', false)).toBeNull();
  });

  it('reads and persists Supabase user_metadata preferences', async () => {
    const user = {
      id: 'u-123',
      user_metadata: {
        ui_preferences: {
          mode: 'custom',
          modules: { ...DEFAULT_SIMPLE_MODULES, gold: true },
        },
      },
    };
    expect(readMetadataUiPreferences(user).modules.gold).toBe(true);

    const updateUser = vi.fn().mockResolvedValue({ error: null });
    const ok = await persistUiPreferencesToServer(
      user,
      applyModePreset('advanced'),
      { auth: { updateUser } }
    );
    expect(ok).toBe(true);
    expect(updateUser).toHaveBeenCalledWith({
      data: {
        ui_preferences: {
          mode: 'advanced',
          modules: DEFAULT_ADVANCED_MODULES,
        },
      },
    });
  });

  it('counts records tied to each optional module', () => {
    const counts = getModuleRecordCounts({
      displayCurrency: 'USD',
      expenses: [
        { currency: 'MMK' },
        { currency: 'USD' },
        { currency: 'THB' },
      ],
      incomes: [{ id: '1' }],
      savingsGoals: [{ id: 'g1' }, { id: 'g2' }],
      goldTransactions: [{ id: 'x1' }],
      spendingBudgetConfig: { history: [{ id: 'h1' }] },
    });

    expect(counts).toEqual({
      income: 1,
      gold: 1,
      advancedBudget: 1,
      savingsPots: 2,
      multiCurrency: 2,
    });
  });
});
