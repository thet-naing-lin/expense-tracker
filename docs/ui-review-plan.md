# UI code review remediation plan

Actionable checklist generated from the UI code review on 2026-12-13. Work through items one by one in separate chats, verify with `npm test` (and `npm run build` where noted), and mark each item `[x]` once complete.

## How to use this plan in a new chat

Start a new chat and send:

```text
Read docs/ui-review-plan.md and implement the next unchecked task. Run npm test after your changes, and mark that task [x] in docs/ui-review-plan.md.
```

For Task 6 (`App.jsx` and `BudgetBreakdownSection.jsx` decomposition), consider using `/plan` first to align on the hook/component boundaries before editing.

## Task checklist

- [x] **Task 1: Fix date-dependent and timeout test failures**
  - **Files:** `src/lib/demoData.js`, `src/test/App.test.jsx`
  - **What to fix:**
    - In `src/lib/demoData.js` (line 140), `demo-6` uses `daysAgoDate(12)`, which falls inside the current month starting on the 13th of any month and breaks the `$220.00` monthly savings assertion. Anchor past-month demo records explicitly to the previous month.
    - Stabilize `records, updates, edits inline from the budget table, uses Weekly and Ongoing cycles without 2-week option, and clears budget` (line 747) and `tracks monthly savings separately from other/extra savings in monthly goal progress` (line 942) against calendar boundaries (for example via `vi.useFakeTimers` / `vi.setSystemTime`).
    - Split the oversized test `supports expenses, savings goals, deposits/withdrawals, monthly goal, comparison chart, currency switching, and export` (line 80, timed out at 5,162 ms) into smaller focused tests, and replace fragile CSS/DOM traversal selectors (`div[class*="px-3.5 py-3"]`, `.closest('div').parentElement`).
  - **Verification:** `npm test` passes 100%.

- [ ] **Task 2: Centralize modal Escape handling, focus trap, and focus restoration**
  - **Files:** `src/components/ModalShell.jsx` and all 12 modal components (`ExpenseModal.jsx`, `CategoriesModal.jsx`, `IncomeModal.jsx`, `MonthlyBudgetModal.jsx`, `EndBudgetCycleModal.jsx`, `AccountDataModal.jsx`, `ExportModal.jsx`, `GoldTransactionModal.jsx`, `GoldSettingsModal.jsx`, `SavingsGoalModal.jsx`, `MonthlyTargetModal.jsx`, `CurrencySettingsModal.jsx`)
  - **What to fix:**
    - Add a ref-counted/stacked modal registry in `ModalShell.jsx` so `Escape` only closes the topmost open modal (fixing the bug where pressing `Escape` in `CategoriesModal` stacked over `ExpenseModal` closes both modals).
    - Trap `Tab` / `Shift+Tab` focus inside the topmost modal panel and restore focus to the previously focused trigger element when the modal closes.
    - Remove the 12 duplicated `window.addEventListener('keydown', ...)` Escape `useEffect` hooks from individual modal components.
  - **Verification:** `npm test` passes; add tests in `src/test/ModalShell.test.jsx` covering stacked `Escape` behavior, focus trapping, and focus restoration.

- [ ] **Task 3: Fix keyboard and ARIA accessibility gaps on custom controls**
  - **Files:** `src/components/CustomSelect.jsx`, `src/components/CustomDatePicker.jsx`, `src/components/GoldTransactionModal.jsx`, `src/components/GoldSettingsModal.jsx`, `src/components/Header.jsx`
  - **What to fix:**
    - Replace bare `focus:outline-none` with visible `focus-visible:ring-2` styles in `CustomSelect.jsx` (line 164) and `CustomDatePicker.jsx` (line 136).
    - Add option element `id`s, `aria-activedescendant`, and `scrollIntoView` for highlighted options during keyboard navigation in `CustomSelect.jsx`.
    - Wrap calendar day cells in `role="row"` inside `role="grid"` and support arrow-key date navigation in `CustomDatePicker.jsx`.
    - Add `id`/`htmlFor` and `ariaLabel` to the Date `CustomDatePicker` in `GoldTransactionModal.jsx` (lines 780–783), add `role="radiogroup"` / `role="radio"` / `aria-checked` to funding source buttons (lines 711–747), and add `role="alert"` to error banners in `GoldTransactionModal.jsx` and `GoldSettingsModal.jsx`.
    - Add arrow-key menu navigation and focus management for `role="menu"` popovers in `Header.jsx`.
  - **Verification:** `npm test` passes.

- [ ] **Task 4: Add React Error Boundary and fix correctness quick wins**
  - **Files:** `src/main.jsx`, `src/App.jsx`, `src/components/GoldTransactionModal.jsx`, `src/components/MonthlyBudgetModal.jsx`, `src/components/BudgetBreakdownSection.jsx`, `src/components/CategoriesModal.jsx`, `src/components/AccountDataModal.jsx`, `src/components/SummaryCards.jsx`, `src/components/SavingsSection.jsx`, `src/components/GoldVaultSection.jsx`
  - **What to fix:**
    - Wrap `<App />` (and optionally chart sections) in a React Error Boundary with a friendly recovery UI.
    - Fix `GoldTransactionModal.jsx` line 127 currency fallback (`displayCurrency || 'MMK'`).
    - Use `generateUuid()` instead of `` `budget-${Date.now()}` `` for new budget entry IDs in `MonthlyBudgetModal.jsx` and `BudgetBreakdownSection.jsx`.
    - Make category rename + category settings save atomic in `CategoriesModal.jsx` / `App.jsx` so expense records and custom categories cannot drift if one step fails.
    - Prevent midnight re-renders from resetting unsaved forms in `MonthlyBudgetModal.jsx` and `EndBudgetCycleModal.jsx` by not putting `getTodayLocalDate()` directly in reset `useEffect` dependencies.
    - Add `min-w-0` to the header text container in `AccountDataModal.jsx` (line 165) and bump `h-7 w-7` mobile icon buttons to `h-9 w-9` in `SummaryCards.jsx`, `SavingsSection.jsx`, and `GoldVaultSection.jsx`.
  - **Verification:** `npm test` passes.

- [ ] **Task 5: Optimize context memoization, modal mounting, and chart bundle splitting**
  - **Files:** `src/lib/I18nContext.jsx`, `src/App.jsx`, `src/components/CategoryChart.jsx`, `src/components/DailyExpensesSection.jsx`
  - **What to fix:**
    - Memoize `createTranslator(language)` and the context value object in `I18nProvider` (`src/lib/I18nContext.jsx`) with `useMemo`.
    - Conditionally mount closed modals in `src/App.jsx` (matching `GoldTransactionModal` and `GoldSettingsModal`) and memoize or remove inline `workspaceSettings` object literals.
    - Lazy-load `CategoryChart` and `DailyExpensesSection` (or their Recharts views) with `React.lazy` and `Suspense` so `charts-vendor` is not parsed on initial mobile load.
  - **Verification:** `npm test` and `npm run build` pass.

- [ ] **Task 6: Decompose `src/App.jsx` and oversized feature components**
  - **Files:** `src/App.jsx`, `src/components/BudgetBreakdownSection.jsx`, `src/components/Toast.jsx` (and new hooks/subcomponents under `src/lib/` or `src/hooks/` and `src/components/`)
  - **What to fix:**
    - Extract auth/sync orchestration (`commitHybridWrite`, outbox/offline listeners, `loadAccountData`) and domain mutation handlers out of `src/App.jsx` (4,607 lines) into focused custom hooks.
    - Isolate `Toast` state so 4-second auto-dismiss timers do not re-render the dashboard.
    - Split `BudgetBreakdownSection.jsx` (1,228 lines) into focused subcomponents (`BudgetSummaryStrip`, `BudgetHistoryList`, `BudgetWeekList`, `BudgetDayTable`, `BudgetInlineDayEditor`).
  - **Verification:** `npm test` and `npm run build` pass.

- [ ] **Task 7: Complete i18n coverage and unify theme/chart color tokens**
  - **Files:** `src/lib/i18n.js`, `src/index.css`, `src/components/Toast.jsx`, `src/components/NavigationTabs.jsx`, `src/components/SummaryCards.jsx`, `src/components/FilterBar.jsx`, `src/components/ExpenseList.jsx`, `src/components/GoldVaultSection.jsx`, `src/components/GoldSettingsModal.jsx`, `src/components/CategoriesModal.jsx`, `src/components/CategoryChart.jsx`, `src/components/DailyExpensesSection.jsx`, modal fallback error messages
  - **What to fix:**
    - Move remaining hardcoded English `aria-label`s, inline labels (`tx`, `Fee:`), and fallback error strings into `TRANSLATIONS` in `src/lib/i18n.js` for `en`, `my`, and `zh`.
    - Deduplicate hardcoded theme/chart hex colors (`#ddd0ae`, `#675a44`, `#f4e9cc`, `#020617`) by deriving chart colors from CSS custom properties defined in `src/index.css`.
    - Check whether `react-is` in `package.json` is required by `recharts` or can be removed.
  - **Verification:** `npm test` and `npm run build` pass.
