# UI code review remediation plan (Round 2)

Actionable checklist generated from the follow-up UI code review on 2026-12-14. Work through items one by one in separate chats, verify with `npm test` (and `npm run build` where noted), and mark each item `[x]` once complete.

## How to use this plan in a new chat

Start a new chat and send:

```text
Read docs/review-fix/ui-review-plan-2.md and implement the next unchecked task. Run npm test after your changes, and mark that task [x] in docs/review-fix/ui-review-plan-2.md.
```

## Task checklist

- [x] **Task 1: Fix custom category rename persistence in hybrid mode**
  - **Files:** `src/hooks/useSettingsAndBudgetMutations.js`, `src/components/CategoriesModal.jsx`, `src/App.jsx`, `src/test/AppHybrid.test.jsx`
  - **What to fix:**
    - In `handleSaveCustomCategories` (`src/hooks/useSettingsAndBudgetMutations.js`, lines 448–472), stop placing `custom_categories: nextCategories` at the root of `nextSnapshot`; instead build `nextSettings = buildNextSettings({ custom_categories: nextCategories })` and pass `settings: nextSettings` in `nextSnapshot`.
    - Queue a `user_settings` upsert op alongside `category_rename` in `ops`, pass `fromServerSettings: true` to `commitHybridWrite`, and select the toast based on `conflicts` / `synced` (`toastSavedOffline` when offline, `toastCategoriesSynced` when synced).
    - Remove the unused `handleRenameCategory` function and `onRenameCategory` prop from `src/hooks/useSettingsAndBudgetMutations.js`, `src/App.jsx`, and `src/components/CategoriesModal.jsx`.
    - Add a hybrid integration test in `src/test/AppHybrid.test.jsx` verifying that renaming a custom category updates both expense records and `user_settings.custom_categories` across online/offline sync.
  - **Verification:** `npm test` passes 100%.

- [x] **Task 2: Stabilize `commitHybridWrite` and `handleDeleteGoldTx` closures**
  - **Files:** `src/hooks/useAuthAndSync.js`, `src/hooks/useGoldMutations.js`, `src/test/AppHybrid.test.jsx`
  - **What to fix:**
    - In `src/hooks/useAuthAndSync.js`, track `session`, `activeUserId`, and `activeUserEmail` with refs (or wrap `commitHybridWrite`, `buildNextSettings`, and `persistSettings` in `useCallback`) so mutation callbacks never capture stale auth session state.
    - Add `t` to the dependency array of the auth listener `useEffect` in `src/hooks/useAuthAndSync.js` (line 303).
    - Include `commitHybridWrite` in `handleDeleteGoldTx`'s `useCallback` dependency array in `src/hooks/useGoldMutations.js` (line 424).
    - Add a test in `src/test/AppHybrid.test.jsx` confirming online gold transaction deletion flushes immediately after session resolution.
  - **Verification:** `npm test` passes 100%.

- [x] **Task 3: Prevent open modals from resetting unsaved form state**
  - **Files:** `src/components/MonthlyBudgetModal.jsx`, `src/components/GoldTransactionModal.jsx`, `src/components/CategoriesModal.jsx` (and tests under `src/test/`)
  - **What to fix:**
    - In `MonthlyBudgetModal.jsx` (lines 57–135), initialize form state only when `isOpen` transitions to `true` (or on mount) rather than re-running when `budgetConfig`, `budgetEntries`, or `budgetBreakdown` change (which currently snaps `mode` back to `initialMode` on `keepOpen: true` edits/deletes or midnight `todayDate` updates).
    - In `GoldTransactionModal.jsx` (lines 65–148), initialize only when opening or switching `editingTx?.id` / `initialTxType`, rather than resetting unsaved weight, price, and note inputs whenever `goldPortfolio`, `goldSettings`, `savingsGoals`, or `purityChoices` update in the background.
    - In `CategoriesModal.jsx` (lines 41–53), remove `customCategories.length` from the initialization `useEffect` dependencies so deleting one category does not wipe an in-progress edit of another category.
    - Add component tests verifying unsaved modal inputs survive background prop updates and `keepOpen` entry edits preserve `'add'` mode.
  - **Verification:** `npm test` passes 100%.

- [x] **Task 4: Add delete confirmation and error handling for past budget cycles**
  - **Files:** `src/components/BudgetHistoryList.jsx`, `src/components/BudgetBreakdownSection.jsx`, `src/test/BudgetBreakdownSection.test.jsx`
  - **What to fix:**
    - Add an inline `confirmDeleteId` two-step confirmation flow (matching `IncomeSection` and `GoldVaultSection`) to the delete action in `BudgetHistoryList.jsx` (lines 129–141) so a single accidental click cannot delete an archived cycle and its budget entries.
    - In `BudgetBreakdownSection.jsx` (`handleDeleteCycle`, lines 248–254), `await onDeleteHistoryCycle(cycleId)` inside `try/catch` and surface errors cleanly instead of leaving an unhandled promise rejection.
    - Add tests in `src/test/BudgetBreakdownSection.test.jsx` covering cancel/confirm cycle deletion and error handling.
  - **Verification:** `npm test` passes 100%.

- [ ] **Task 5: Fix Gold input accessibility, mobile `Header` menu keyboard navigation, and button HTML semantics**
  - **Files:** `src/components/GoldTransactionModal.jsx`, `src/components/GoldSettingsModal.jsx`, `src/components/Header.jsx`, `src/components/BudgetHistoryList.jsx`, `src/components/ExportModal.jsx`, `src/components/AccountDataModal.jsx`, `src/lib/i18n.js`, `src/test/AccessibilityControls.test.jsx`
  - **What to fix:**
    - Add accessible labels (`<label className="sr-only">` or `aria-label`) to the custom purity `<input>` in `GoldTransactionModal.jsx` (line 577) and the add-custom-purity `<input>` in `GoldSettingsModal.jsx` (line 265), and replace bare `outline-none` on Gold inputs with visible `focus-visible:ring-2` focus rings.
    - In `Header.jsx` (lines 73–115 and 508–685), include the mobile menu language buttons in keyboard navigation (e.g., `role="menuitemradio"` + `aria-checked` inside `role="menu"`, or convert the mobile popover to a focus-trapped `role="dialog"`) so `ArrowUp`/`ArrowDown` and `Tab` behave consistently and focus cannot escape behind the backdrop.
    - Replace block-level `<div>` / `<p>` children inside `<button>` elements in `BudgetHistoryList.jsx` (lines 57–105), `ExportModal.jsx` (lines 365–409), and `AccountDataModal.jsx` (lines 338–384) with `<span className="block ...">` for valid HTML5 phrasing content.
    - Add accessibility assertions in `src/test/AccessibilityControls.test.jsx` for the Gold custom-purity inputs and mobile `Header` language/menu keyboard navigation.
  - **Verification:** `npm test` passes 100%.

- [ ] **Task 6: Translate remaining hardcoded English strings (`en`, `my`, `zh`)**
  - **Files:** `src/lib/i18n.js`, `src/components/ErrorBoundary.jsx`, `src/components/GoldSettingsModal.jsx`, `src/components/ExportModal.jsx`, `src/components/AuthView.jsx`, `src/hooks/useAuthAndSync.js`, `src/test/I18nAndThemeTokens.test.jsx`
  - **What to fix:**
    - Add translation keys across `en`, `my`, and `zh` in `TRANSLATIONS` (`src/lib/i18n.js`) for:
      - `GoldSettingsModal.jsx` line 100 (`Enter a valid non-negative price for {purity}`)
      - `ExportModal.jsx` line 183 (`No valid records found in the selected file.`)
      - `AuthView.jsx` line 127 (`Authentication failed. Please try again.`)
      - `useAuthAndSync.js` line 117 (`Authenticated User`)
      - `ErrorBoundary.jsx` lines 29, 32, 43, 50 (`Something went wrong`, `An unexpected error occurred. You can try reloading the page.`, `Try again`, `Reload page`)
    - In `ErrorBoundary.jsx` (which sits above `I18nProvider` in `src/main.jsx`), resolve localized strings using `getInitialLanguage()` and `TRANSLATIONS` with an English fallback.
    - Keep `src/test/I18nAndThemeTokens.test.jsx` passing with identical keys across `en`, `my`, and `zh`.
  - **Verification:** `npm test` passes 100%.

- [ ] **Task 7: Lazy-load heavy modals to reduce initial bundle size under 500 kB**
  - **Files:** `src/App.jsx`, `src/components/MonthlyTargetModal.jsx`, `src/test/PerformanceAndLazyCharts.test.jsx`
  - **What to fix:**
    - Convert heavy/infrequent modal imports in `src/App.jsx` (`ExportModal`, `AccountDataModal`, `GoldTransactionModal`, `GoldSettingsModal`, `MonthlyBudgetModal`, `EndBudgetCycleModal`, and optionally `AuthView` / `CategoriesModal` / `IncomeModal`) to `React.lazy` wrapped in `<Suspense fallback={null}>` (note: match named exports cleanly or add default exports).
    - Clean up unused `allowClearButton` / `clearLabel` props in `MonthlyTargetModal.jsx`.
    - Add a test or build check verifying lazy modal loading works seamlessly and `vite build` produces an initial JS chunk under 500 kB without the chunk-size warning.
  - **Verification:** `npm test` and `npm run build` pass cleanly.
