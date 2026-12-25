# Expense Tracker — Personal Multi-Currency Expense Tracker

A clean, mobile-first personal expense tracker built with **React (Vite)**, **Tailwind CSS**, **Recharts**, **Lucide React**, and **Supabase (Auth + PostgreSQL)**. Runs 100% free on Supabase & Vercel free tiers and syncs expenses and custom exchange rates seamlessly across phone and desktop.

> 📖 **Using the app?** Read the [User Manual](./docs/USER_MANUAL.md) for step-by-step guidance.

## Features

- **Authentication, Password Management & Data Isolation**: Email/password sign-up, sign-in, **Forgot / Reset Password** (`PASSWORD_RECOVERY`), in-app **Change Password**, **Clear Data** (records-only or full reset), and permanent **Delete Account** via Supabase Auth, Edge Functions, and PostgreSQL **Row Level Security (RLS)**.
- **Multi-Currency Support (`MMK`, `USD`, `THB`, `SGD`, `TWD`)**:
  - Every expense preserves its original `amount` and `currency`.
  - Global header display currency switcher converts all summary cards, charts, and transaction equivalents in real time.
  - **Currency Settings** modal lets you edit exchange rates (`1 USD = X <currency>`) and sync them across devices via `user_settings`.
- **Full Expense CRUD & Analytics**:
  - Add, edit, and delete (with tap confirmation) expenses with amount, currency, built-in or **custom categories** (with custom colors & icons synced across devices), date, and note.
  - Filter by month and category, plus real-time note search.
  - Summary cards (**Total Spent** excluding savings, **This Month's Spending**, **Total Saved**, **Top Category**) and responsive charts (Spending Donut, Spending Bar, and **Savings vs. Spending** monthly comparison via Recharts).
  - **Spending Budgets, Past Cycles & Income Splits**: Track Monthly, Weekly, Ongoing, or Custom budget cycles with day-by-day and week-by-week breakdowns, archive ended cycles into **History**, and record income with automatic Savings vs. Spending Budget splits.
  - **Savings Hub & Gold Vault**: Set a synced **Monthly Savings Goal** with progress bar & savings rate, create **Savings Goals / Pots** (e.g., Emergency Fund, Travel), record deposits or withdrawals directly via the `Add Expense` (`Savings`) flow (including optionally deducting a deposit from your Spending Budget via a linked negative `budget-sav-*` entry), and track gold savings in **Myanmar Kyat / Pae / Yway** (or grams) with preset/custom purities, buy/sell cashflow options, market prices, and profit/loss.
  - **Simple / Advanced / Custom Workspace Mode**: Start with a clean **Simple** workspace by default or switch to **Advanced** (or toggle individual modules: **Income & Splits**, **Gold Vault**, **Custom Budget Periods**, **Savings Goals & Links**, **Multi-Currency Picker**) from **Mode & Modules**. Preferences persist in `localStorage` + Supabase Auth `user_metadata` with zero DB migrations, auto-detect active features for existing accounts, and never delete hidden records.
  - **Offline-First PWA & Multi-Device Sync**: Installable Progressive Web App with IndexedDB caching, queued offline mutations, automatic reconnect sync, and 3-way `user_settings` conflict merging.
  - **Import & Export / Account Migration**: Export to **CSV** (UTF-8 BOM for Myanmar/Thai/Chinese script compatibility in Excel, optionally including Income, Budget & Gold rows) or **JSON** (`backup_version: 2` full workspace backup), and import CSV spreadsheets or JSON backups with duplicate detection and UUID link remapping.
- **Mobile-First & Desktop Sidebar UX, Dark Mode & Multi-Language**: Thumb-reachable bottom `"Add Expense"` CTA, swipe navigation, and stacked transaction cards on mobile; collapsible left sidebar on desktop (`lg+`) with dedicated **Expenses**, **Income & Splits**, **Budget**, **Analytics**, **Savings**, **Gold Vault**, and **All** views synced to `#/<tab>` URL hashes; interactive **User Guide** tour; **Paper Ledger** light theme / dark mode toggle; and full **English / Burmese (မြန်မာ) / Chinese (中文)** interface switcher.
- **Usage Analytics (Admin-Only)**: Privacy-safe pageview and key-action tracking stored in Supabase (`public.usage_events`) with no financial amounts or PII, plus an admin-only **Usage Analytics** dashboard modal gated by `public.is_usage_analytics_admin()`.

---

## 1. Local Development Setup

### Prerequisites

- Node.js 18+ (or 20+/24+)
- A free [Supabase](https://supabase.com/) account

### Install & Run

```bash
npm install
cp .env.example .env
```

Fill in `.env` with your Supabase project credentials (see Step 2 below), then start the dev server:

```bash
npm run dev
```

Run tests and production build verification:

```bash
npm test
npm run build
```

> **Note:** If `.env` is not configured yet, the login screen provides a **Preview Local Demo** button so you can explore the UI locally before connecting Supabase.

---

## 2. Supabase Setup (100% Free Tier)

1. Go to [supabase.com](https://supabase.com/) and create a new project.
2. Open **SQL Editor** → **New Query**, paste the entire contents of [`schema.sql`](./schema.sql), and click **Run**.
   - This creates (or safely upgrades) `public.savings_goals`, `public.expenses`, `public.incomes`, `public.gold_transactions`, `public.user_settings`, and `public.usage_events`, sets up automatic `updated_at` triggers, auto-provisions default settings on sign-up, adds the `public.is_usage_analytics_admin()` check, and enables strict **Row Level Security (RLS)** policies (`SELECT`, `INSERT`, `UPDATE`, `DELETE` scoped to `auth.uid() = user_id`, with insert-only tracking and admin-only reads on `usage_events`).
3. Open **Project Settings** → **API** (or **Data API** / **API Keys**):
   - Copy your **Project URL** into `VITE_SUPABASE_URL`.
   - Copy your **anon public** key into `VITE_SUPABASE_ANON_KEY`.
   - Never expose your `service_role` secret key in frontend code.
4. Configure **Authentication** → **Providers** → **Email**:
   - Email/Password is enabled by default.
   - _(Optional for quick personal testing)_ Under **Authentication** → **Sign In / Providers** → **Email**, you can toggle **Confirm email** off if you want immediate sign-in after registration without clicking an email confirmation link.
5. Under **Authentication** → **URL Configuration**:
   - For local dev, ensure `http://localhost:5173` is allowed in **Redirect URLs**.
   - After deploying to Vercel, add your Vercel production URL (e.g., `https://your-app.vercel.app`) as **Site URL** and in **Redirect URLs**.
6. *(Optional — Required for **Delete Account**)* Deploy the included [`supabase/functions/delete-account/index.ts`](./supabase/functions/delete-account/index.ts) Edge Function (via Supabase CLI or Dashboard Edge Functions editor with **Verify JWT** turned off, since the function validates the caller via `auth.getUser()`):
   ```bash
   npx supabase functions deploy delete-account --no-verify-jwt
   ```

---

## 3. Deploying to Vercel (Free Hobby Tier)

1. Push this repository to GitHub, GitLab, or Bitbucket.
2. Go to [vercel.com](https://vercel.com/) → **Add New Project** and import your repository.
3. Keep the detected **Vite** framework preset (`npm run build`, output directory `dist`).
4. Add the Environment Variables in Vercel Project Settings:
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase `anon` public key
5. Click **Deploy**.
6. Copy your deployed `https://*.vercel.app` URL into Supabase **Authentication** → **URL Configuration** (**Site URL** and **Redirect URLs**).

Once deployed, install or bookmark the site on your phone's home screen ("Add to Home Screen") and open it on your desktop — signing in with the same account syncs your expenses, display currency, and custom exchange rates automatically.

---

## Project Structure

```text
├── schema.sql                  # Supabase tables, triggers, and RLS policies
├── supabase/functions/
│   └── delete-account/         # Edge Function for authenticated account deletion
├── .env.example                # Environment variable template
├── vercel.json                 # SPA rewrite rule for Vercel hosting
├── src/
│   ├── App.jsx                 # Root auth gate, status banners, & dashboard layout
│   ├── hooks/                  # Auth/sync, UI preferences, filters/derived data, modal & mutation hooks
│   │   └── sync/               # Session auth & optimistic hybrid write hooks
│   ├── lib/
│   │   ├── constants.js        # Supported currencies, categories, defaults
│   │   ├── currency.js         # Cross-currency conversion & formatting
│   │   ├── expenses.js         # Domain barrel re-export (date, income, budget, stats, export/import)
│   │   ├── domain/             # Pure calculation, budget engine, & backup modules
│   │   ├── gold.js             # Myanmar gold units, purity valuation & P/L
│   │   ├── expenseService.js   # Supabase repository barrel re-export
│   │   ├── services/           # Sanitizers, CRUD helpers, & domain repositories
│   │   ├── offlineDb.js        # IndexedDB snapshots & offline outbox
│   │   ├── syncEngine.js       # Multi-device sync barrel re-export
│   │   ├── sync/               # Conflict merging & topological outbox flush orchestration
│   │   ├── uiPreferences.js    # Simple/Advanced mode presets, detection & persistence
│   │   ├── usageTracker.js     # Privacy-safe Supabase usage event tracker
│   │   ├── usageStats.js       # Admin usage analytics aggregation helpers
│   │   ├── userGuide.js        # Interactive first-time user guide steps & state
│   │   ├── workspaceUtils.js   # Sorting, income-link sync, & budget helpers
│   │   ├── i18n.js             # EN / MY / ZH translation entry point
│   │   ├── locales/            # Split locale dictionaries (en, my, zh)
│   │   └── supabaseClient.js   # Supabase browser client initialization
│   └── components/             # Mobile-first UI, DesktopSidebar & lazy-loaded modals
│       ├── budget/             # Budget modal form helpers, cycle selector & entry list
│       ├── expenses/           # Expense row cards/rows & modal savings sub-form
│       ├── export/             # Backup Export & Import tab panels
│       ├── gold/               # Kyat/Pae/Yway ↔ Gram weight & purity inputs
│       └── header/             # Accessible menu keyboard hook, account & mobile menus
└── src/test/                   # Vitest unit & integration test suites
```
