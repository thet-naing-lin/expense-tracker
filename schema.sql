-- =============================================================================
-- Personal Expense Tracker - Supabase PostgreSQL Schema & RLS Policies
-- =============================================================================
-- Run this entire script in your Supabase Dashboard -> SQL Editor -> New Query.
-- It is idempotent and safe to run on both fresh setups and existing installs
-- (upgrades existing tables cleanly without deleting data).
-- =============================================================================

-- Enable pgcrypto if not already enabled (for gen_random_uuid)
create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Helper Functions
-- -----------------------------------------------------------------------------

-- Automatically keep updated_at current on every UPDATE
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Validate that exchange_rates JSONB contains positive numeric rates for all supported currencies
create or replace function public.is_valid_exchange_rates(rates jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
  required_currency text;
  currencies text[] := array['USD', 'MMK', 'THB', 'SGD', 'TWD'];
begin
  if rates is null or jsonb_typeof(rates) <> 'object' then
    return false;
  end if;

  foreach required_currency in array currencies loop
    if not (rates ? required_currency) then
      return false;
    end if;

    if jsonb_typeof(rates -> required_currency) <> 'number' then
      return false;
    end if;

    if (rates ->> required_currency)::numeric <= 0 then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

-- Validate that spending_budget_config JSONB has a supported period_type, optional YYYY-MM-DD dates,
-- and optional cycle_id / started_at / history archived cycle metadata
create or replace function public.is_valid_spending_budget_config(cfg jsonb)
returns boolean
language plpgsql
immutable
as $$
begin
  if cfg is null or jsonb_typeof(cfg) <> 'object' then
    return false;
  end if;

  if not (cfg ? 'period_type')
     or jsonb_typeof(cfg -> 'period_type') <> 'string'
     or (cfg ->> 'period_type') not in ('monthly', 'weekly', 'ongoing', 'custom') then
    return false;
  end if;

  if (cfg ? 'start_date')
     and jsonb_typeof(cfg -> 'start_date') <> 'null'
     and (jsonb_typeof(cfg -> 'start_date') <> 'string'
          or (cfg ->> 'start_date') !~ '^\d{4}-\d{2}-\d{2}$') then
    return false;
  end if;

  if (cfg ? 'end_date')
     and jsonb_typeof(cfg -> 'end_date') <> 'null'
     and (jsonb_typeof(cfg -> 'end_date') <> 'string'
          or (cfg ->> 'end_date') !~ '^\d{4}-\d{2}-\d{2}$') then
    return false;
  end if;

  return true;
end;
$$;

-- Validate that spending_budget_entries JSONB is an array of { id, amount, currency, entry_date, note }
create or replace function public.is_valid_spending_budget_entries(entries jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
  item jsonb;
begin
  if entries is null or jsonb_typeof(entries) <> 'array' then
    return false;
  end if;

  if jsonb_array_length(entries) > 200 then
    return false;
  end if;

  for item in select * from jsonb_array_elements(entries) loop
    if jsonb_typeof(item) <> 'object' then
      return false;
    end if;
    if jsonb_typeof(item -> 'id') <> 'string'
       or char_length(trim(item ->> 'id')) < 1 then
      return false;
    end if;
    if jsonb_typeof(item -> 'amount') <> 'number'
       or (item ->> 'amount')::numeric = 0
       or ((item ->> 'amount')::numeric < 0
           and trim(item ->> 'id') not like 'budget-sav-%') then
      return false;
    end if;
    if jsonb_typeof(item -> 'currency') <> 'string'
       or (item ->> 'currency') not in ('MMK', 'USD', 'THB', 'SGD', 'TWD') then
      return false;
    end if;
    if jsonb_typeof(item -> 'entry_date') <> 'string'
       or (item ->> 'entry_date') !~ '^\d{4}-\d{2}-\d{2}$' then
      return false;
    end if;
    if (item ? 'note')
       and jsonb_typeof(item -> 'note') <> 'null'
       and (jsonb_typeof(item -> 'note') <> 'string'
            or char_length(item ->> 'note') > 200) then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

-- Validate that custom_categories JSONB is an array of { name, color } objects
create or replace function public.is_valid_custom_categories(cats jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
  item jsonb;
begin
  if cats is null or jsonb_typeof(cats) <> 'array' then
    return false;
  end if;

  if jsonb_array_length(cats) > 50 then
    return false;
  end if;

  for item in select * from jsonb_array_elements(cats) loop
    if jsonb_typeof(item) <> 'object' then
      return false;
    end if;
    if jsonb_typeof(item -> 'name') <> 'string'
       or char_length(trim(item ->> 'name')) < 1
       or char_length(trim(item ->> 'name')) > 40 then
      return false;
    end if;
    if jsonb_typeof(item -> 'color') <> 'string'
       or char_length(trim(item ->> 'color')) < 1
       or char_length(trim(item ->> 'color')) > 20 then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

-- Validate that spending_budget_config JSONB has a supported period_type, optional YYYY-MM-DD dates,
-- and optional cycle_id / started_at / history archived cycle metadata
create or replace function public.is_valid_spending_budget_config(cfg jsonb)
returns boolean
language plpgsql
immutable
as $$
begin
  if cfg is null or jsonb_typeof(cfg) <> 'object' then
    return false;
  end if;

  if not (cfg ? 'period_type')
     or jsonb_typeof(cfg -> 'period_type') <> 'string'
     or (cfg ->> 'period_type') not in ('monthly', 'weekly', 'ongoing', 'custom') then
    return false;
  end if;

  if (cfg ? 'start_date')
     and jsonb_typeof(cfg -> 'start_date') <> 'null'
     and (jsonb_typeof(cfg -> 'start_date') <> 'string'
          or (cfg ->> 'start_date') !~ '^\d{4}-\d{2}-\d{2}$') then
    return false;
  end if;

  if (cfg ? 'end_date')
     and jsonb_typeof(cfg -> 'end_date') <> 'null'
     and (jsonb_typeof(cfg -> 'end_date') <> 'string'
          or (cfg ->> 'end_date') !~ '^\d{4}-\d{2}-\d{2}$') then
    return false;
  end if;

  return true;
end;
$$;

-- Validate that spending_budget_entries JSONB is an array of { id, amount, currency, entry_date, note }
create or replace function public.is_valid_spending_budget_entries(entries jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
  item jsonb;
begin
  if entries is null or jsonb_typeof(entries) <> 'array' then
    return false;
  end if;

  if jsonb_array_length(entries) > 200 then
    return false;
  end if;

  for item in select * from jsonb_array_elements(entries) loop
    if jsonb_typeof(item) <> 'object' then
      return false;
    end if;
    if jsonb_typeof(item -> 'id') <> 'string'
       or char_length(trim(item ->> 'id')) < 1 then
      return false;
    end if;
    if jsonb_typeof(item -> 'amount') <> 'number'
       or (item ->> 'amount')::numeric = 0
       or ((item ->> 'amount')::numeric < 0
           and trim(item ->> 'id') not like 'budget-sav-%') then
      return false;
    end if;
    if jsonb_typeof(item -> 'currency') <> 'string'
       or (item ->> 'currency') not in ('MMK', 'USD', 'THB', 'SGD', 'TWD') then
      return false;
    end if;
    if jsonb_typeof(item -> 'entry_date') <> 'string'
       or (item ->> 'entry_date') !~ '^\d{4}-\d{2}-\d{2}$' then
      return false;
    end if;
    if (item ? 'note')
       and jsonb_typeof(item -> 'note') <> 'null'
       and (jsonb_typeof(item -> 'note') <> 'string'
            or char_length(item ->> 'note') > 200) then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

-- Validate that gold_settings JSONB has a non-negative target_yway and valid prices_by_purity map
create or replace function public.is_valid_gold_settings(gs jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
  purity_key text;
  entry jsonb;
begin
  if gs is null or jsonb_typeof(gs) <> 'object' then
    return false;
  end if;

  if (gs ? 'target_yway')
     and jsonb_typeof(gs -> 'target_yway') <> 'number' then
    return false;
  end if;

  if (gs ? 'target_yway')
     and (gs ->> 'target_yway')::numeric < 0 then
    return false;
  end if;

  if (gs ? 'prices_by_purity') then
    if jsonb_typeof(gs -> 'prices_by_purity') <> 'object' then
      return false;
    end if;
    for purity_key, entry in select * from jsonb_each(gs -> 'prices_by_purity') loop
      if char_length(trim(purity_key)) < 1 or char_length(trim(purity_key)) > 40 then
        return false;
      end if;
      if jsonb_typeof(entry) <> 'object' then
        return false;
      end if;
      if jsonb_typeof(entry -> 'price_per_kyat') <> 'number'
         or (entry ->> 'price_per_kyat')::numeric < 0 then
        return false;
      end if;
      if jsonb_typeof(entry -> 'currency') <> 'string'
         or (entry ->> 'currency') not in ('MMK', 'USD', 'THB', 'SGD', 'TWD') then
        return false;
      end if;
    end loop;
  end if;

  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------

-- 1. Savings Goals / Pots table: dedicated buckets for tracking savings targets
create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  target_amount numeric(18, 4) not null check (target_amount > 0),
  currency text not null check (currency in ('MMK', 'USD', 'THB', 'SGD', 'TWD')),
  color text not null default '#06b6d4' check (char_length(color) <= 20),
  client_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.savings_goals
  add column if not exists client_updated_at timestamptz;

create index if not exists idx_savings_goals_user_created
  on public.savings_goals (user_id, created_at asc);

-- 2. Expenses table: stores each expense / savings transaction in original amount & currency
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  amount numeric(18, 4) not null check (amount > 0),
  currency text not null check (currency in ('MMK', 'USD', 'THB', 'SGD', 'TWD')),
  category text not null constraint expenses_category_length_check check (
    char_length(trim(category)) between 1 and 40
  ),
  expense_date date not null default current_date,
  note text not null default '' check (char_length(note) <= 500),
  savings_goal_id uuid references public.savings_goals(id) on delete set null,
  savings_type text not null default 'deposit' check (savings_type in ('deposit', 'withdrawal')),
  savings_source text not null default 'monthly' check (savings_source in ('monthly', 'extra')),
  client_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.expenses
  add column if not exists client_updated_at timestamptz;

-- Safe upgrade if public.expenses existed with the old 7-category check constraint
do $$
declare
  cname text;
begin
  for cname in
    select conname
    from pg_constraint
    where conrelid = 'public.expenses'::regclass
      and contype = 'c'
      and conname <> 'expenses_category_length_check'
      and pg_get_constraintdef(oid) ilike '%category%'
  loop
    execute format('alter table public.expenses drop constraint if exists %I', cname);
  end loop;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'expenses_category_length_check'
      and conrelid = 'public.expenses'::regclass
  ) then
    alter table public.expenses
      add constraint expenses_category_length_check
      check (char_length(trim(category)) between 1 and 40);
  end if;
end $$;

-- Safe upgrade if public.expenses existed before Savings Goals were added
alter table public.expenses
  add column if not exists savings_goal_id uuid references public.savings_goals(id) on delete set null;

alter table public.expenses
  add column if not exists savings_type text not null default 'deposit';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'expenses_savings_type_check'
      and conrelid = 'public.expenses'::regclass
  ) then
    alter table public.expenses
      add constraint expenses_savings_type_check
      check (savings_type in ('deposit', 'withdrawal'));
  end if;
end $$;

-- Safe upgrade if public.expenses existed before savings_source (monthly vs extra) was added
alter table public.expenses
  add column if not exists savings_source text not null default 'monthly';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'expenses_savings_source_check'
      and conrelid = 'public.expenses'::regclass
  ) then
    alter table public.expenses
      add constraint expenses_savings_source_check
      check (savings_source in ('monthly', 'extra'));
  end if;
end $$;

-- Indexes for fast per-user date filtering, category summaries, and savings goal lookups
create index if not exists idx_expenses_user_date
  on public.expenses (user_id, expense_date desc, created_at desc);

create index if not exists idx_expenses_user_category
  on public.expenses (user_id, category);

create index if not exists idx_expenses_savings_goal
  on public.expenses (user_id, savings_goal_id)
  where savings_goal_id is not null;

-- 3. User Settings table: syncs display currency, exchange rates, & monthly savings goal
--    Exchange rates are expressed relative to 1 USD (e.g., 1 USD = 4500 MMK)
create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_currency text not null default 'USD' check (
    display_currency in ('MMK', 'USD', 'THB', 'SGD', 'TWD')
  ),
  exchange_rates jsonb not null default '{
    "USD": 1,
    "MMK": 4500,
    "THB": 34.5,
    "SGD": 1.34,
    "TWD": 32.5
  }'::jsonb check (public.is_valid_exchange_rates(exchange_rates)),
  monthly_savings_goal numeric(18, 4) not null default 0 check (monthly_savings_goal >= 0),
  monthly_savings_goal_currency text not null default 'USD' check (
    monthly_savings_goal_currency in ('MMK', 'USD', 'THB', 'SGD', 'TWD')
  ),
  monthly_spending_budget numeric(18, 4) not null default 0 check (monthly_spending_budget >= 0),
  monthly_spending_budget_currency text not null default 'USD' check (
    monthly_spending_budget_currency in ('MMK', 'USD', 'THB', 'SGD', 'TWD')
  ),
  spending_budget_config jsonb not null default '{"period_type":"monthly","start_date":null,"end_date":null}'::jsonb check (
    public.is_valid_spending_budget_config(spending_budget_config)
  ),
  spending_budget_entries jsonb not null default '[]'::jsonb check (
    public.is_valid_spending_budget_entries(spending_budget_entries)
  ),
  custom_categories jsonb not null default '[]'::jsonb check (
    public.is_valid_custom_categories(custom_categories)
  ),
  gold_settings jsonb not null default '{"target_yway":0,"prices_by_purity":{}}'::jsonb check (
    public.is_valid_gold_settings(gold_settings)
  ),
  client_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_settings
  add column if not exists client_updated_at timestamptz;

-- Safe upgrade if public.user_settings existed before Monthly Goals / Budget / Custom Categories were added
alter table public.user_settings
  add column if not exists monthly_savings_goal numeric(18, 4) not null default 0;

alter table public.user_settings
  add column if not exists monthly_savings_goal_currency text not null default 'USD';

alter table public.user_settings
  add column if not exists monthly_spending_budget numeric(18, 4) not null default 0;

alter table public.user_settings
  add column if not exists monthly_spending_budget_currency text not null default 'USD';

alter table public.user_settings
  add column if not exists spending_budget_config jsonb not null default '{"period_type":"monthly","start_date":null,"end_date":null}'::jsonb;

alter table public.user_settings
  add column if not exists spending_budget_entries jsonb not null default '[]'::jsonb;

alter table public.user_settings
  add column if not exists custom_categories jsonb not null default '[]'::jsonb;

alter table public.user_settings
  add column if not exists gold_settings jsonb not null default '{"target_yway":0,"prices_by_purity":{}}'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_monthly_goal_nonneg_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_monthly_goal_nonneg_check
      check (monthly_savings_goal >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_monthly_goal_currency_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_monthly_goal_currency_check
      check (monthly_savings_goal_currency in ('MMK', 'USD', 'THB', 'SGD', 'TWD'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_monthly_budget_nonneg_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_monthly_budget_nonneg_check
      check (monthly_spending_budget >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_monthly_budget_currency_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_monthly_budget_currency_check
      check (monthly_spending_budget_currency in ('MMK', 'USD', 'THB', 'SGD', 'TWD'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_spending_budget_config_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_spending_budget_config_check
      check (public.is_valid_spending_budget_config(spending_budget_config));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_spending_budget_entries_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_spending_budget_entries_check
      check (public.is_valid_spending_budget_entries(spending_budget_entries));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_custom_categories_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_custom_categories_check
      check (public.is_valid_custom_categories(custom_categories));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_gold_settings_check'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_gold_settings_check
      check (public.is_valid_gold_settings(gold_settings));
  end if;
end $$;

-- 4. Incomes table: tracks received money (salary, pocket money, gifts) and optional auto-splits
--    into Savings deposits and Spending Budget top-ups
create table if not exists public.incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  amount numeric(18, 4) not null check (amount > 0),
  currency text not null check (currency in ('MMK', 'USD', 'THB', 'SGD', 'TWD')),
  source text not null default 'Pocket Money' check (char_length(trim(source)) between 1 and 60),
  income_date date not null default current_date,
  note text not null default '' check (char_length(note) <= 500),
  saved_amount numeric(18, 4) not null default 0 check (saved_amount >= 0),
  spending_amount numeric(18, 4) not null default 0 check (spending_amount >= 0),
  savings_source text not null default 'extra' check (savings_source in ('monthly', 'extra')),
  savings_goal_id uuid references public.savings_goals(id) on delete set null,
  linked_savings_expense_id uuid references public.expenses(id) on delete set null,
  linked_budget_entry_id text,
  client_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint incomes_split_sum_check check (saved_amount + spending_amount <= amount + 0.0001)
);

alter table public.incomes
  add column if not exists client_updated_at timestamptz;

create index if not exists idx_incomes_user_date
  on public.incomes (user_id, income_date desc, created_at desc);

-- 5. Gold Transactions table: tracks gold buy/sell weights (canonical yway) and cashflow links
create table if not exists public.gold_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tx_type text not null check (tx_type in ('buy', 'sell')),
  weight_yway numeric(18, 4) not null check (weight_yway > 0),
  purity text not null default '16ပဲရည် (24K)' check (char_length(trim(purity)) between 1 and 40),
  total_amount numeric(18, 4) not null check (total_amount >= 0),
  making_fee numeric(18, 4) not null default 0 check (making_fee >= 0),
  currency text not null check (currency in ('MMK', 'USD', 'THB', 'SGD', 'TWD')),
  funding_source text not null default 'monthly_savings' check (
    funding_source in (
      'monthly_savings',
      'extra_savings',
      'transfer_pot',
      'gold_only',
      'deposit_pot',
      'add_income'
    )
  ),
  savings_goal_id uuid references public.savings_goals(id) on delete set null,
  linked_expense_id uuid references public.expenses(id) on delete set null,
  linked_income_id uuid references public.incomes(id) on delete set null,
  tx_date date not null default current_date,
  note text not null default '' check (char_length(note) <= 500),
  client_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.gold_transactions
  add column if not exists client_updated_at timestamptz;

create index if not exists idx_gold_transactions_user_date
  on public.gold_transactions (user_id, tx_date desc, created_at desc);

-- -----------------------------------------------------------------------------
-- Triggers
-- -----------------------------------------------------------------------------

drop trigger if exists set_savings_goals_updated_at on public.savings_goals;
create trigger set_savings_goals_updated_at
  before update on public.savings_goals
  for each row
  execute function public.set_updated_at();

drop trigger if exists set_expenses_updated_at on public.expenses;
create trigger set_expenses_updated_at
  before update on public.expenses
  for each row
  execute function public.set_updated_at();

drop trigger if exists set_user_settings_updated_at on public.user_settings;
create trigger set_user_settings_updated_at
  before update on public.user_settings
  for each row
  execute function public.set_updated_at();

drop trigger if exists set_incomes_updated_at on public.incomes;
create trigger set_incomes_updated_at
  before update on public.incomes
  for each row
  execute function public.set_updated_at();

drop trigger if exists set_gold_transactions_updated_at on public.gold_transactions;
create trigger set_gold_transactions_updated_at
  before update on public.gold_transactions
  for each row
  execute function public.set_updated_at();

-- Auto-provision default user_settings row when a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Row Level Security (RLS) & Table Privileges
-- -----------------------------------------------------------------------------

-- Ensure unauthenticated/anon users cannot read or mutate user tables
revoke all on public.savings_goals from anon, public;
revoke all on public.expenses from anon, public;
revoke all on public.user_settings from anon, public;
revoke all on public.incomes from anon, public;
revoke all on public.gold_transactions from anon, public;

grant select, insert, update, delete on public.savings_goals to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert, update, delete on public.user_settings to authenticated;
grant select, insert, update, delete on public.incomes to authenticated;
grant select, insert, update, delete on public.gold_transactions to authenticated;

alter table public.savings_goals enable row level security;
alter table public.expenses enable row level security;
alter table public.user_settings enable row level security;
alter table public.incomes enable row level security;
alter table public.gold_transactions enable row level security;

-- Savings Goals policies (users can only access their own goals)
drop policy if exists "savings_goals_select_own" on public.savings_goals;
create policy "savings_goals_select_own"
  on public.savings_goals
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "savings_goals_insert_own" on public.savings_goals;
create policy "savings_goals_insert_own"
  on public.savings_goals
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "savings_goals_update_own" on public.savings_goals;
create policy "savings_goals_update_own"
  on public.savings_goals
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "savings_goals_delete_own" on public.savings_goals;
create policy "savings_goals_delete_own"
  on public.savings_goals
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Expenses policies (users can only access their own records)
drop policy if exists "expenses_select_own" on public.expenses;
create policy "expenses_select_own"
  on public.expenses
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "expenses_insert_own" on public.expenses;
create policy "expenses_insert_own"
  on public.expenses
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      savings_goal_id is null
      or exists (
        select 1
        from public.savings_goals g
        where g.id = savings_goal_id
          and g.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "expenses_update_own" on public.expenses;
create policy "expenses_update_own"
  on public.expenses
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      savings_goal_id is null
      or exists (
        select 1
        from public.savings_goals g
        where g.id = savings_goal_id
          and g.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "expenses_delete_own" on public.expenses;
create policy "expenses_delete_own"
  on public.expenses
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- User Settings policies (users can only access their own settings)
drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own"
  on public.user_settings
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own"
  on public.user_settings
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own"
  on public.user_settings
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_delete_own" on public.user_settings;
create policy "user_settings_delete_own"
  on public.user_settings
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Incomes policies (users can only access their own income records)
drop policy if exists "incomes_select_own" on public.incomes;
create policy "incomes_select_own"
  on public.incomes
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "incomes_insert_own" on public.incomes;
create policy "incomes_insert_own"
  on public.incomes
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      savings_goal_id is null
      or exists (
        select 1
        from public.savings_goals g
        where g.id = savings_goal_id
          and g.user_id = (select auth.uid())
      )
    )
    and (
      linked_savings_expense_id is null
      or exists (
        select 1
        from public.expenses e
        where e.id = linked_savings_expense_id
          and e.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "incomes_update_own" on public.incomes;
create policy "incomes_update_own"
  on public.incomes
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      savings_goal_id is null
      or exists (
        select 1
        from public.savings_goals g
        where g.id = savings_goal_id
          and g.user_id = (select auth.uid())
      )
    )
    and (
      linked_savings_expense_id is null
      or exists (
        select 1
        from public.expenses e
        where e.id = linked_savings_expense_id
          and e.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "incomes_delete_own" on public.incomes;
create policy "incomes_delete_own"
  on public.incomes
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Gold Transactions policies (users can only access their own gold records)
drop policy if exists "gold_transactions_select_own" on public.gold_transactions;
create policy "gold_transactions_select_own"
  on public.gold_transactions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "gold_transactions_insert_own" on public.gold_transactions;
create policy "gold_transactions_insert_own"
  on public.gold_transactions
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      savings_goal_id is null
      or exists (
        select 1
        from public.savings_goals g
        where g.id = savings_goal_id
          and g.user_id = (select auth.uid())
      )
    )
    and (
      linked_expense_id is null
      or exists (
        select 1
        from public.expenses e
        where e.id = linked_expense_id
          and e.user_id = (select auth.uid())
      )
    )
    and (
      linked_income_id is null
      or exists (
        select 1
        from public.incomes i
        where i.id = linked_income_id
          and i.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "gold_transactions_update_own" on public.gold_transactions;
create policy "gold_transactions_update_own"
  on public.gold_transactions
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      savings_goal_id is null
      or exists (
        select 1
        from public.savings_goals g
        where g.id = savings_goal_id
          and g.user_id = (select auth.uid())
      )
    )
    and (
      linked_expense_id is null
      or exists (
        select 1
        from public.expenses e
        where e.id = linked_expense_id
          and e.user_id = (select auth.uid())
      )
    )
    and (
      linked_income_id is null
      or exists (
        select 1
        from public.incomes i
        where i.id = linked_income_id
          and i.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "gold_transactions_delete_own" on public.gold_transactions;
create policy "gold_transactions_delete_own"
  on public.gold_transactions
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- Anonymous Usage Analytics (insert-only, no PII / financial data)
-- ============================================================================
create table if not exists public.usage_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (event_type in ('pageview', 'event')),
  path text not null check (
    char_length(path) between 1 and 120
    and path ~ '^/?[a-zA-Z0-9/_:-]+$'
  ),
  title text check (title is null or char_length(title) <= 120),
  session_id text not null check (
    char_length(session_id) between 8 and 64
    and session_id ~ '^[a-zA-Z0-9-]+$'
  ),
  is_demo boolean not null default false,
  locale text check (locale is null or char_length(locale) <= 16),
  viewport_width integer check (
    viewport_width is null
    or (viewport_width between 0 and 16384)
  ),
  referrer_host text check (referrer_host is null or char_length(referrer_host) <= 120),
  created_at timestamptz not null default now()
);

create index if not exists usage_events_created_at_idx
  on public.usage_events (created_at desc);

create index if not exists usage_events_type_path_created_idx
  on public.usage_events (event_type, path, created_at desc);

alter table public.usage_events enable row level security;

-- Insert-only policy for both pre-login (/auth, Demo) and signed-in sessions.
-- No UPDATE/DELETE policies are granted; SELECT is restricted strictly to the
-- app owner account below.
drop policy if exists "usage_events_insert_anonymous" on public.usage_events;
create policy "usage_events_insert_anonymous"
  on public.usage_events
  for insert
  to anon, authenticated
  with check (
    event_type in ('pageview', 'event')
    and char_length(path) between 1 and 120
    and path ~ '^/?[a-zA-Z0-9/_:-]+$'
    and (title is null or char_length(title) <= 120)
    and char_length(session_id) between 8 and 64
    and session_id ~ '^[a-zA-Z0-9-]+$'
    and (locale is null or char_length(locale) <= 16)
    and (viewport_width is null or viewport_width between 0 and 16384)
    and (referrer_host is null or char_length(referrer_host) <= 120)
  );

drop policy if exists "usage_events_select_admin" on public.usage_events;
create policy "usage_events_select_admin"
  on public.usage_events
  for select
  to authenticated
  using ((select auth.uid()) = '2ccd6e04-1b7c-4138-bc0c-3ff9326ca09f'::uuid);

create or replace function public.is_usage_analytics_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select (select auth.uid()) = '2ccd6e04-1b7c-4138-bc0c-3ff9326ca09f'::uuid;
$$;

revoke all on function public.is_usage_analytics_admin() from public, anon;
grant execute on function public.is_usage_analytics_admin() to authenticated;
