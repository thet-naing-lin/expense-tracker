# Modular refactoring plan (Phases 1 to 4)

Step-by-step refactoring checklist generated from the codebase size and structure audit on 2026-12-16. Each task is scoped to be small, safe, and independently verifiable so it can be committed cleanly one step at a time without breaking features, UI styling, tests, or Supabase sync.

## How to use this plan in a new chat

Start a new chat and send:

```text
Read docs/review-fix/refactoring-plan.md and implement the next unchecked step. Run npm test and npm run build after your changes, mark that step [x] in docs/review-fix/refactoring-plan.md, and suggest a commit message.
```

## Non-negotiable guardrails

- Preserve all public export signatures on `src/lib/expenses.js`, `src/lib/expenseService.js`, `src/lib/syncEngine.js`, and `src/lib/i18n.js` via barrel re-exports so existing app code and unit tests continue importing from the same entry points.
- Preserve all UI `className` styles, `aria-*` attributes, `data-testid` attributes, and i18n keys unless a test explicitly verifies a structural improvement.
- Keep `vi.mock('../lib/supabaseClient.js', ...)` boundaries intact across `src/test/`.
- Keep `React.lazy` + `<Suspense>` chunk splitting intact for heavy modals and charts so initial bundle chunks stay clean (`PerformanceAndLazyCharts.test.jsx`).
- Do not over-fragment cohesive 400–600 line domain components (`SummaryCards.jsx`, `AccountDataModal.jsx`, `EndBudgetCycleModal.jsx`, `BudgetBreakdownSection.jsx`, `GoldVaultSection.jsx`, `SavingsSection.jsx`, `IncomeModal.jsx`) or domain-scoped mutation hooks (`useGoldMutations.js`, `useIncomeMutations.js`, `useSettingsAndBudgetMutations.js`) or pure modules (`gold.js`, `offlineDb.js`, `workspaceUtils.js`).

## Baseline check (before Phase 1)

- [x] **Step 0.1: Confirm clean baseline tests and build**
  - **Command:** `npm test` and `npm run build`
  - **Goal:** Verify the working tree starts green before any refactoring edits.

## Phase 1: Pure data and domain utility splits (zero network risk)

### Step 1.1: Split `src/lib/i18n.js` (2,635 lines) by locale

- [x] **Step 1.1: Extract `en`, `my`, and `zh` translation dictionaries**
  - **Target files:** `src/lib/i18n.js`, new `src/lib/locales/en.js`, `src/lib/locales/my.js`, `src/lib/locales/zh.js`
  - **Tasks:**
    - Move `TRANSLATIONS.en`, `TRANSLATIONS.my`, and `TRANSLATIONS.zh` into `src/lib/locales/en.js`, `src/lib/locales/my.js`, and `src/lib/locales/zh.js`.
    - Optionally group `CATEGORY_TRANSLATIONS` and `CURRENCY_NAME_TRANSLATIONS` cleanly alongside or keep them in `i18n.js`.
    - Re-assemble and export `TRANSLATIONS`, `LANGUAGES`, `VALID_LANGUAGE_CODES`, `LANGUAGE_STORAGE_KEY`, `getLanguageMeta`, `getInitialLanguage`, `applyLanguage`, `CATEGORY_TRANSLATIONS`, and `CURRENCY_NAME_TRANSLATIONS` from `src/lib/i18n.js`.
  - **Verification:** `npm test` (especially `src/test/i18n.test.js` and `src/test/I18nAndThemeTokens.test.jsx`) and `npm run build`.
  - **Suggested commit:** `refactor(i18n): split locale dictionaries into src/lib/locales`

### Step 1.2: Split `src/lib/expenses.js` (3,128 lines) into domain modules with a barrel re-export

- [x] **Step 1.2a: Extract date helpers and income utilities**
  - **Target files:** `src/lib/expenses.js`, new `src/lib/domain/dateUtils.js`, new `src/lib/domain/incomeUtils.js`
  - **Tasks:**
    - Move `getTodayLocalDate`, `getCurrentYearMonth`, `formatMonthLabel`, `formatExpenseDate`, `formatDailyHeadingDate`, `getAvailableMonths`, `addDaysToLocalDate`, `diffLocalDays`, and `formatDateRangeLabel` into `src/lib/domain/dateUtils.js`.
    - Move `calculateIncomeStats`, `filterIncomes`, and `reconcileIncomesWithLinkedExpenses` into `src/lib/domain/incomeUtils.js`.
    - Re-export all moved functions from `src/lib/expenses.js`.
  - **Verification:** `npm test` and `npm run build`.
  - **Suggested commit:** `refactor(domain): extract dateUtils and incomeUtils from expenses`

- [x] **Step 1.2b: Extract budget cycle engine**
  - **Target files:** `src/lib/expenses.js`, new `src/lib/domain/budgetEngine.js`
  - **Tasks:**
    - Move `calculateMonthlyBudgetStatus`, `resolveActiveBudgetPeriod`, `resolveTargetBudgetCycleForDate`, `reconcileOrphanedBudgetEntries`, `passesCycleTimestampBounds`, `filterBudgetEntriesForCycle`, `filterExpensesForCycle`, `sumBudgetEntriesInPeriod`, `calculatePeriodBudgetBreakdown`, and `buildBudgetCycleHistory` into `src/lib/domain/budgetEngine.js`.
    - Re-export public functions from `src/lib/expenses.js`.
  - **Verification:** `npm test` (including `src/test/BudgetBreakdownSection.test.jsx` and `src/test/expenses.test.js`) and `npm run build`.
  - **Suggested commit:** `refactor(domain): extract budgetEngine from expenses`

- [x] **Step 1.2c: Extract filtering, stats, and list merging**
  - **Target files:** `src/lib/expenses.js`, new `src/lib/domain/expenseStats.js`
  - **Tasks:**
    - Move entry classifiers (`isSavingsEntry`, `isBudgetEntry`, `isIncomeSplitEntry`, `getSavingsSource`, `getSignedSavingsAmount`), `buildBudgetListItems`, `mergeExpenseAndBudgetListItems`, `filterExpenses`, `calculateDashboardStats`, `calculateMonthlyComparison`, `calculateDailySpendingSummary`, `groupExpensesByDate`, and `calculateSavingsGoalsSummary` into `src/lib/domain/expenseStats.js`.
    - Re-export all public functions from `src/lib/expenses.js`.
  - **Verification:** `npm test` and `npm run build`.
  - **Suggested commit:** `refactor(domain): extract expenseStats and list helpers`

- [x] **Step 1.2d: Extract CSV/JSON export and deduplicate import parsing**
  - **Target files:** `src/lib/expenses.js`, new `src/lib/domain/exportBackup.js`, new `src/lib/domain/importParser.js`
  - **Tasks:**
    - Move `escapeCsvCell`, `buildExpensesCSV`, `buildExpensesJSON`, and `triggerFileDownload` into `src/lib/domain/exportBackup.js`.
    - Move `parseCsvRows`, `normalizeImported*`, `build*Fingerprint`, and `parseImportFileContent` into `src/lib/domain/importParser.js`.
    - Deduplicate the 5 identical duplicate-filtering loops inside `parseImportFileContent` (goals, expenses, incomes, gold transactions, budget entries) into a shared `deduplicateImportedItems` helper while keeping identical output fields and counts.
    - Keep `src/lib/expenses.js` as a clean barrel re-export file.
  - **Verification:** `npm test` and `npm run build`.
  - **Suggested commit:** `refactor(domain): extract exportBackup and deduplicate importParser`

## Phase 2: Supabase service and offline sync engine

### Step 2.1: Deduplicate and split `src/lib/expenseService.js` (1,758 lines)

- [x] **Step 2.1a: Extract sanitizers and shared schema-fallback CRUD helper**
  - **Target files:** `src/lib/expenseService.js`, new `src/lib/services/sanitizers.js`, new `src/lib/services/crudHelpers.js`
  - **Tasks:**
    - Move `DEFAULT_*` normalizers (`normalizeBudgetHistory`, `normalizeBudgetConfig`, `normalizeBudgetEntries`, `normalizeCustomCategories`, `validateCustomCategoryInput`, `sanitizeExpensePayload`, `sanitizeSavingsGoalPayload`, `sanitizeIncomePayload`, and row normalizers) into `src/lib/services/sanitizers.js`.
    - Extract shared Supabase helpers (`assertClient`, `fetchPagedRows`, `isMissingClientTimestampError`, `isMissingSchemaErrorFor`, and reusable `client_updated_at` fallback wrappers for `fetchPaged`, `fetchById`, `createWithFallback`, `updateWithFallback`, `deleteRow`) into `src/lib/services/crudHelpers.js`.
    - Re-export sanitizers and error guards from `src/lib/expenseService.js`.
  - **Verification:** `npm test` (`src/test/expenseService.test.js`, `src/test/expenses.test.js`) and `npm run build`.
  - **Suggested commit:** `refactor(services): extract sanitizers and shared CRUD fallback helpers`

- [ ] **Step 2.1b: Split repositories by domain (`expenseRepo`, `ledgerRepo`, `settingsAccountRepo`)**
  - **Target files:** `src/lib/expenseService.js`, new `src/lib/services/expenseRepo.js`, new `src/lib/services/ledgerRepo.js`, new `src/lib/services/settingsAccountRepo.js`
  - **Tasks:**
    - Move `expenses` + `savings_goals` + `renameCategoryInExpenses` into `src/lib/services/expenseRepo.js`.
    - Move `incomes` + `gold_transactions` CRUD into `src/lib/services/ledgerRepo.js` using `crudHelpers.js` to eliminate repeated `client_updated_at` retry boilerplate.
    - Move `fetchUserSettings`, `saveUserSettings`, `clearAllUserData`, and `deleteCurrentUserAccount` into `src/lib/services/settingsAccountRepo.js`.
    - Keep `src/lib/expenseService.js` as a clean barrel re-export file.
  - **Verification:** `npm test` (`expenseService.test.js`, `AppHybrid.test.jsx`) and `npm run build`.
  - **Suggested commit:** `refactor(services): split expenseService into domain repositories`

### Step 2.2: Split `src/lib/syncEngine.js` (1,024 lines)

- [ ] **Step 2.2: Separate conflict merge logic from outbox flush orchestration**
  - **Target files:** `src/lib/syncEngine.js`, new `src/lib/sync/conflictMerge.js`, new `src/lib/sync/outboxProcessor.js`
  - **Tasks:**
    - Move error classifiers (`isNavigatorOnline`, `isNetworkError`, `isAuthError`, `isNotFoundError`, `isDuplicateKeyError`, `isForeignKeyError`), `mergeUserSettings`, `overlayPendingOpsOnSnapshot`, and `createDefaultSettingsSnapshot` into `src/lib/sync/conflictMerge.js`.
    - Move `getEntityHandlers`, `createWithRecovery`, `updateWithConflictResolution`, `processSingleOutboxOp`, `flushOutbox`, and `syncAccount` into `src/lib/sync/outboxProcessor.js`.
    - Keep `src/lib/syncEngine.js` as the public barrel re-export.
  - **Verification:** `npm test` (`src/test/syncEngine.test.js`, `src/test/AppHybrid.test.jsx`) and `npm run build`.
  - **Suggested commit:** `refactor(sync): split syncEngine into conflictMerge and outboxProcessor`

## Phase 3: Hooks and `App.jsx` slimming

### Step 3.1: Deduplicate mutation feedback and extract import executor

- [ ] **Step 3.1: Extract `notifyMutationOutcome` and `importExecutor.js`**
  - **Target files:** `src/hooks/useExpenseAndGoalMutations.js`, `src/hooks/useIncomeMutations.js`, `src/hooks/useGoldMutations.js`, `src/hooks/useSettingsAndBudgetMutations.js`, `src/hooks/useAccountAndImportMutations.js`, new `src/hooks/mutationHelpers.js`, new `src/hooks/importExecutor.js`
  - **Tasks:**
    - Extract the repeated `conflicts` / `!synced` / success toast decision pattern across mutation hooks into `notifyMutationOutcome` in `src/hooks/mutationHelpers.js`.
    - Extract the pure goal/expense/income/gold/budget/settings ID-remapping and outbox-op builder out of `handleImportData` in `src/hooks/useAccountAndImportMutations.js` into `src/hooks/importExecutor.js`.
  - **Verification:** `npm test` and `npm run build`.
  - **Suggested commit:** `refactor(hooks): extract notifyMutationOutcome and importExecutor`

### Step 3.2: Split `src/hooks/useAuthAndSync.js` (773 lines)

- [ ] **Step 3.2: Extract `useAuthSession` and `useHybridWrite`**
  - **Target files:** `src/hooks/useAuthAndSync.js`, new `src/hooks/sync/useAuthSession.js`, new `src/hooks/sync/useHybridWrite.js`
  - **Tasks:**
    - Move Supabase auth session resolution, `onAuthStateChange`, `online`/`offline` listeners, and offline session persistence into `src/hooks/sync/useAuthSession.js`.
    - Move `commitHybridWrite`, `buildNextSettings`, and `persistSettings` into `src/hooks/sync/useHybridWrite.js`.
    - Keep `useAuthAndSync` as the composed facade returning the exact same object shape.
  - **Verification:** `npm test` (`AppHybrid.test.jsx`, `App.test.jsx`) and `npm run build`.
  - **Suggested commit:** `refactor(hooks): split useAuthSession and useHybridWrite from useAuthAndSync`

### Step 3.3: Slim down `src/App.jsx` (1,531 lines)

- [ ] **Step 3.3a: Extract `useWorkspaceFilters`, `useWorkspaceDerivedData`, and `useModalRegistry`**
  - **Target files:** `src/App.jsx`, new `src/hooks/useWorkspaceFilters.js`, new `src/hooks/useWorkspaceDerivedData.js`, new `src/hooks/useModalRegistry.js`
  - **Tasks:**
    - Move filter state (`selectedMonth`, `selectedDate`, `dailyMonth`, `selectedCategory`, `selectedSavingsSource`, `searchQuery`, `showBudgetInList`), `activeTab`, scroll restoration refs/effects, `handleSelectTab`, `handleNavigateToExpenseDay`, and `resetFilters` into `src/hooks/useWorkspaceFilters.js`.
    - Move the 16 derived `useMemo` calculations (`reconciledIncomes` through `workspaceSettings`) into `src/hooks/useWorkspaceDerivedData.js`.
    - Move the modal open/editing states and `handleOpen*` callbacks into `src/hooks/useModalRegistry.js`.
  - **Verification:** `npm test` and `npm run build`.
  - **Suggested commit:** `refactor(app): extract workspace filter, derived data, and modal hooks`

- [ ] **Step 3.3b: Extract `AppModals.jsx` from `src/App.jsx`**
  - **Target files:** `src/App.jsx`, new `src/components/AppModals.jsx`
  - **Tasks:**
    - Move the 11 modal JSX blocks and lazy-loaded modal `<Suspense fallback={null}>` wrappers from `src/App.jsx` into `src/components/AppModals.jsx`.
    - Keep `lazyNamed` definitions intact so Vite produces identical lazy chunks.
    - Keep `src/App.jsx` focused on auth gate, status banners, loading skeleton, and main dashboard layout (~300–400 lines).
  - **Verification:** `npm test` (`PerformanceAndLazyCharts.test.jsx`, `App.test.jsx`, `AppHybrid.test.jsx`) and `npm run build`.
  - **Suggested commit:** `refactor(app): extract AppModals from App.jsx`

## Phase 4: Top heavy UI components

- [ ] **Step 4.1: Split `src/components/GoldTransactionModal.jsx` (886 lines)**
  - **Target files:** `src/components/GoldTransactionModal.jsx`, new `src/components/gold/GoldWeightInputs.jsx`
  - **Tasks:**
    - Extract Kyat/Pae/Yway ↔ Gram conversion inputs and purity selector fields into `src/components/gold/GoldWeightInputs.jsx`.
    - Preserve all `aria-label` / `<label>` associations, focus rings, and modal state-preservation behavior.
  - **Verification:** `npm test` (`AccessibilityControls.test.jsx`, `ModalStatePreservation.test.jsx`, `GoldVault.test.jsx`) and `npm run build`.
  - **Suggested commit:** `refactor(gold): extract GoldWeightInputs from GoldTransactionModal`

- [ ] **Step 4.2: Split `src/components/MonthlyBudgetModal.jsx` (869 lines)**
  - **Target files:** `src/components/MonthlyBudgetModal.jsx`, new `src/components/budget/budgetModalForm.js`
  - **Tasks:**
    - Move `buildMonthlyBudgetFormState`, period preview calculation, and payload builder helpers into `src/components/budget/budgetModalForm.js`.
    - Optionally extract the entry list / cycle configuration section if still over 450 lines.
  - **Verification:** `npm test` (`ModalStatePreservation.test.jsx`, `BudgetBreakdownSection.test.jsx`) and `npm run build`.
  - **Suggested commit:** `refactor(budget): extract budgetModalForm helpers from MonthlyBudgetModal`

- [ ] **Step 4.3: Split `src/components/ExportModal.jsx` (778 lines)**
  - **Target files:** `src/components/ExportModal.jsx`, new `src/components/export/ExportTabPanel.jsx`, new `src/components/export/ImportTabPanel.jsx`
  - **Tasks:**
    - Extract the Export tab panel (CSV/JSON scope and download actions) into `ExportTabPanel.jsx`.
    - Extract the Import tab panel (drag-and-drop reader, duplicate handling, preview summary, settings restore toggle) into `ImportTabPanel.jsx`.
    - Keep `ExportModal.jsx` as the thin tab-switching modal shell.
  - **Verification:** `npm test` (`App.test.jsx`, `AccessibilityControls.test.jsx`) and `npm run build`.
  - **Suggested commit:** `refactor(export): split ExportTabPanel and ImportTabPanel from ExportModal`

- [ ] **Step 4.4: Split `src/components/ExpenseList.jsx` (777 lines)**
  - **Target files:** `src/components/ExpenseList.jsx`, new `src/components/expenses/ExpenseRow.jsx`
  - **Tasks:**
    - Extract row-level formatting and meta badges (`renderIncomeSplitMeta`, `renderBudgetMeta`, `renderSavingsMeta`, inline delete confirmation, edit/delete actions) into `src/components/expenses/ExpenseRow.jsx`.
    - Keep `ExpenseList.jsx` focused on empty states, grouped vs flat toggle, and `visibleLimit` pagination.
  - **Verification:** `npm test` (`App.test.jsx`, `AppHybrid.test.jsx`) and `npm run build`.
  - **Suggested commit:** `refactor(expenses): extract ExpenseRow from ExpenseList`

- [ ] **Step 4.5: Split `src/components/Header.jsx` (722 lines)**
  - **Target files:** `src/components/Header.jsx`, new `src/components/header/useMenuNavigation.js`, new `src/components/header/DesktopAccountMenu.jsx`, new `src/components/header/MobileNavDrawer.jsx`
  - **Tasks:**
    - Extract shared keyboard navigation (`ArrowUp`/`ArrowDown`/`ArrowLeft`/`ArrowRight`/`Home`/`End`/`Tab`/`Escape`) and outside-click closing into `useMenuNavigation.js`.
    - Extract the desktop account dropdown into `DesktopAccountMenu.jsx` and the portal mobile menu drawer into `MobileNavDrawer.jsx`.
  - **Verification:** `npm test` (`AccessibilityControls.test.jsx`, `App.test.jsx`) and `npm run build`.
  - **Suggested commit:** `refactor(header): extract menu navigation hook and desktop/mobile menus`

- [ ] **Step 4.6 (Optional): Extract Savings fields in `src/components/ExpenseModal.jsx` (721 lines)**
  - **Target files:** `src/components/ExpenseModal.jsx`, new `src/components/expenses/SavingsFieldsSection.jsx`
  - **Tasks:**
    - Extract the `category === 'Savings'` sub-form (deposit/withdrawal toggle, monthly vs extra source, goal selector, and "also record expense" toggle) into `SavingsFieldsSection.jsx`.
  - **Verification:** `npm test` and `npm run build`.
  - **Suggested commit:** `refactor(expenses): extract SavingsFieldsSection from ExpenseModal`
