# Backend & data-layer code review remediation plan

Actionable checklist generated from the backend & Supabase data-layer review on 2026-12-15, ordered from **High** to **Low** risk. Work through items one by one in separate chats, verify with `npm test` (and `npm run build` where noted), and mark each item `[x]` once complete.

## How to use this plan in a new chat

Start a new chat and send:

```text
Read docs/review-fix/backend-review-plan.md and implement the next unchecked task. Run npm test after your changes, and mark that task [x] in docs/review-fix/backend-review-plan.md.
```

## Task checklist

### High Risk

- [x] **Task 1: Fix overly broad `isMissing*SchemaError` predicates that break FK recovery and swallow errors**
  - **Files:** `src/lib/expenseService.js`, `src/test/expenseService.test.js`, `src/test/syncEngine.test.js`
  - **What to fix:**
    - In `src/lib/expenseService.js` (lines 44–87), change `isMissingIncomeSchemaError`, `isMissingGoldSchemaError`, and `isMissingSavingsSchemaError` from `||` across error codes and `message.includes(...)` to require **both** a missing-schema error code (`42703`, `42P01`, `PGRST204`, `PGRST205`) **and** a matching table/column token (using a shared helper such as `MISSING_SCHEMA_CODES.has(code)`).
    - Verify `wrapIncomeSchemaError` (lines 1328–1335) and `wrapGoldSchemaError` (lines 1508–1515) no longer strip `23503` (FK violation), `23514` (check constraint), or `42501` (RLS permission) error codes, and verify `clearAllUserData` (lines 1683–1707) and `fetchIncomes` / `fetchGoldTransactions` / `fetchSavingsGoals` surface non-schema errors instead of returning empty arrays or ignoring delete failures.
    - Add unit tests in `src/test/expenseService.test.js` and `src/test/syncEngine.test.js` confirming `23503`, `23514`, and `42501` errors on `incomes` and `gold_transactions` preserve their Postgres error codes and that `syncEngine.js` `23503` FK recovery works for `income` and `gold_transaction` ops.
  - **Verification:** `npm test` passes 100%.

- [x] **Task 2: Eliminate the `enqueueOutboxOp` coalescing vs. `flushOutbox` `opId` race condition**
  - **Files:** `src/lib/offlineDb.js`, `src/lib/syncEngine.js`, `src/test/syncEngine.test.js`
  - **What to fix:**
    - In `src/lib/offlineDb.js` (lines 151–270), serialize `enqueueOutboxOp` per `userId` with an in-memory promise queue so concurrent reads/writes cannot clobber each other.
    - Prevent `enqueueOutboxOp` from mutating an op currently being flushed by `flushOutbox`, or track an op revision/generation (and `inFlightOpIds` in `src/lib/syncEngine.js`, lines 768–795) so `flushOutbox` never calls `removeOutboxOp(op.opId)` on an op that was updated while its network request was in flight, and re-drains newly queued ops before resolving.
    - Add regression tests in `src/test/syncEngine.test.js` simulating an edit/delete or `user_settings` upsert enqueued while `flushOutbox` is awaiting a slow Supabase response, verifying the newer mutation stays in the outbox and is synced.
  - **Verification:** `npm test` passes 100%.

- [ ] **Task 3: Enforce cross-user parent ownership on foreign-key references in RLS policies**
  - **Files:** `schema.sql`
  - **What to fix:**
    - In `schema.sql` (lines 770–887), update `INSERT` and `UPDATE` `WITH CHECK` policies on:
      - `public.expenses`: verify `savings_goal_id is null or exists (select 1 from public.savings_goals g where g.id = savings_goal_id and g.user_id = (select auth.uid()))`.
      - `public.incomes`: verify `savings_goal_id` belongs to `(select auth.uid())` and `linked_savings_expense_id is null or exists (select 1 from public.expenses e where e.id = linked_savings_expense_id and e.user_id = (select auth.uid()))`.
      - `public.gold_transactions`: verify `savings_goal_id`, `linked_expense_id`, and `linked_income_id` belong to `(select auth.uid())` when non-null.
    - Keep all existing policies idempotent (`drop policy if exists ...; create policy ...`).
  - **Verification:** Review SQL syntax and re-run `npm test` to ensure no schema assumption regressions.

### Medium Risk

- [ ] **Task 4: Quarantine permanent `4xx`/constraint outbox errors, fix `enqueuedIds` cleanup, and validate real calendar dates**
  - **Files:** `src/lib/syncEngine.js`, `src/hooks/useAuthAndSync.js`, `src/lib/expenseService.js`, `src/lib/gold.js`, `src/test/syncEngine.test.js`, `src/test/expenseService.test.js`
  - **What to fix:**
    - Add a shared calendar-date validator (checking `YYYY-MM-DD` and verifying the UTC date round-trips without rollover, rejecting e.g. `2026-02-31`) and use it in `sanitizeExpensePayload`, `sanitizeIncomePayload`, and `sanitizeGoldTransactionPayload`.
    - In `src/lib/syncEngine.js` (`flushOutbox`, lines 772–841), classify permanent client/constraint errors (`22003`, `22007`, `22008`, `22P02`, `23502`, `23503`, `23514`, HTTP `400`/`422` excluding missing-schema/auth/network) so the specific failing op is removed/quarantined and reported via `failedOps` rather than halting and poisoning all valid ops queued behind it.
    - In `src/hooks/useAuthAndSync.js` (`commitHybridWrite`, lines 622–631, and `isNonRetryableSchemaOrValidationError`, lines 47–59), avoid deleting `enqueuedIds` when an *older* outbox op failed, and expand non-retryable error codes (`22007`, `22008`, `23502`, `22003`).
    - Add unit tests covering invalid calendar dates and verifying a poisoned op does not block subsequent valid outbox ops in `flushOutbox`.
  - **Verification:** `npm test` passes 100%.

- [ ] **Task 5: Preserve `gold_settings` across legacy `user_settings` fallbacks and fix `handleClearData` settings return**
  - **Files:** `src/lib/expenseService.js`, `src/hooks/useAccountAndImportMutations.js`, `src/test/expenseService.test.js`
  - **What to fix:**
    - In `src/lib/expenseService.js` (lines 876–1249):
      - Add `gold_settings` to `SETTINGS_COLUMNS_LEGACY` (or add `SETTINGS_COLUMNS_WITHOUT_CLIENT_TS` including `gold_settings` and use it whenever `clientUpdatedAt` is omitted or `client_updated_at` is missing from DB).
      - In `saveUserSettings` when `isMissingClientTimestampError(error)` triggers (lines 1117–1133), retry with `basePayload` (preserving `gold_settings`) rather than `basePayloadWithoutGold`.
      - Include `gold_settings: safeGoldSettings` (and `client_updated_at`) in the return values of all legacy fallback branches (lines 1155–1243).
      - In `fetchUserSettings` fallback branches (lines 937–993), if a fallback query succeeds with `data: null`, auto-provision or return properly normalized defaults consistently.
    - In `src/hooks/useAccountAndImportMutations.js` (`handleClearData`, lines 667–668), fix `const saved = await saveUserSettings(activeUserId, { ...preservedSettings, client_updated_at: preservedSettings.updated_at }); nextSettings = saved || preservedSettings;` (since `saveUserSettings` returns the settings row directly, not `{ settings }`).
    - Add tests in `src/test/expenseService.test.js` verifying `gold_settings` is preserved on `saveUserSettings` without `client_updated_at` and during `client_updated_at` fallback.
  - **Verification:** `npm test` passes 100%.

- [ ] **Task 6: Fix `mergeUserSettings` without `baseSettings` and make `nextSeq()` strictly monotonic**
  - **Files:** `src/lib/syncEngine.js`, `src/lib/offlineDb.js`, `src/test/syncEngine.test.js`
  - **What to fix:**
    - In `src/lib/syncEngine.js` (`mergeUserSettings`, lines 223–273), when `!baseSettings`, compare `localVal` vs `remoteVal` directly instead of treating `remoteSettings` as `baseSettings` (which currently makes `remoteTouched` always `false` and lets local overwrite newer remote settings without conflict checks). Resolve differences via `localNewerThanRemote` and record conflicts when `!deepEqual(localVal, remoteVal)`.
    - In `src/lib/offlineDb.js` (`nextSeq`, lines 60–63), replace `Date.now() * 1000 + (memorySeq % 1000)` with a strictly monotonic sequence (`lastSeq = now > lastSeq ? now : lastSeq + 1`) so bulk imports queuing >1,000 ops within 1 ms never wrap out of parent-to-child FK order.
    - Add tests in `src/test/syncEngine.test.js` for `mergeUserSettings` with `baseSettings: null` (both remote-newer and local-newer cases) and bulk >1,000-op ordering in `offlineDb.js`.
  - **Verification:** `npm test` passes 100%.

### Low Risk

- [ ] **Task 7: Clean up `schema.sql` duplicate validators / `search_path` and harden `delete-account` Edge Function**
  - **Files:** `schema.sql`, `supabase/functions/delete-account/index.ts`
  - **What to fix:**
    - In `schema.sql`, remove the duplicate definitions of `public.is_valid_spending_budget_config` and `public.is_valid_spending_budget_entries` (lines 181–264 duplicate lines 61–142), add `set search_path = public, pg_catalog` on `set_updated_at` and `is_valid_*` helper functions, and optionally bound `spending_budget_config.history` (`<= 100`) and `gold_settings.prices_by_purity` key counts.
    - In `supabase/functions/delete-account/index.ts`, support optional `ALLOWED_ORIGIN` env scoping for `Access-Control-Allow-Origin` (falling back to `*` when unset), accept case-insensitive `Bearer <token>` headers (`/^\s*bearer\s+\S+/i`), add TypeScript parameter/return types on `jsonResponse`, and log full auth/delete errors server-side while returning clean JSON error messages.
  - **Verification:** `npm test` and `npm run build` pass cleanly.

- [ ] **Task 8: Modularize `expenseService.js`, align `gold.js` currency validation, and close remaining data/sync test gaps**
  - **Files:** `src/lib/expenseService.js`, `src/lib/gold.js`, `src/test/expenseService.test.js`, `src/test/syncEngine.test.js`
  - **What to fix:**
    - Extract shared pagination, `client_updated_at` retry, and entity CRUD helpers (or split entity modules re-exported from `expenseService.js`) to reduce the 1,764-line file size and eliminate duplicated `fetch*ById` / `create*` / `update*` / `delete*` boilerplate.
    - In `src/lib/gold.js` (`sanitizeGoldTransactionPayload`, lines 173–175), throw `'Unsupported currency selected.'` on invalid currencies to match `sanitizeExpensePayload`, `sanitizeIncomePayload`, and `sanitizeSavingsGoalPayload`.
    - Add missing tests in `src/test/expenseService.test.js` (`gold_transactions` CRUD and `client_updated_at` fallback) and `src/test/syncEngine.test.js` (`23505` duplicate-key recovery, `auth_required` handling, and `inFlightFlushes` / `inFlightSyncs` single-flight deduplication).
  - **Verification:** `npm test` and `npm run build` pass cleanly.
