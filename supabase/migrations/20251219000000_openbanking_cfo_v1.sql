-- Open Banking + Personal CFO v1 foundation
-- Legacy statement upload remains supported; statement_id on transactions is now optional.

-- Bank connections (metadata only — tokens live in bank_connection_secrets)
create table if not exists public.bank_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('plaid', 'yapily')),
  provider_connection_id text not null,
  institution_id text,
  institution_name text,
  status text not null default 'active' check (status in ('pending', 'active', 'error', 'revoked', 'expired')),
  consent_expires_at timestamptz,
  last_synced_at timestamptz,
  sync_cursor text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider, provider_connection_id)
);

create index if not exists idx_bank_connections_user on public.bank_connections(user_id);
create index if not exists idx_bank_connections_user_status on public.bank_connections(user_id, status);

-- Encrypted provider access tokens. RLS enabled with NO policies:
-- authenticated users cannot read or write; service role bypasses RLS.
create table if not exists public.bank_connection_secrets (
  connection_id uuid primary key references public.bank_connections(id) on delete cascade,
  encrypted_access_token text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Extend accounts for connected-bank fields (keep current_balance, balance_as_of)
alter table public.accounts
  add column if not exists connection_id uuid references public.bank_connections(id) on delete set null,
  add column if not exists provider_account_id text,
  add column if not exists account_type text,
  add column if not exists available_balance numeric(18, 2),
  add column if not exists mask text;

create index if not exists idx_accounts_connection on public.accounts(connection_id);
create unique index if not exists idx_accounts_connection_provider_account
  on public.accounts(connection_id, provider_account_id)
  where connection_id is not null and provider_account_id is not null;

-- Transactions: open banking / manual / legacy uploads
alter table public.transactions
  alter column statement_id drop not null;

alter table public.transactions
  add column if not exists source text not null default 'legacy_upload',
  add column if not exists provider_transaction_id text,
  add column if not exists merchant_name text,
  add column if not exists pending boolean not null default false,
  add column if not exists is_internal_transfer boolean not null default false,
  add column if not exists dedupe_hash text;

alter table public.transactions drop constraint if exists transactions_source_check;
alter table public.transactions
  add constraint transactions_source_check
  check (source in ('open_banking', 'manual', 'legacy_upload'));

create unique index if not exists idx_transactions_user_dedupe_hash
  on public.transactions(user_id, dedupe_hash)
  where dedupe_hash is not null;

create unique index if not exists idx_transactions_account_provider_tx
  on public.transactions(account_id, provider_transaction_id)
  where provider_transaction_id is not null;

update public.transactions t
set source = 'manual'
from public.statements s
where t.statement_id = s.id
  and s.file_path = 'manual';

create index if not exists idx_transactions_user_source on public.transactions(user_id, source);
create index if not exists idx_transactions_account_pending on public.transactions(account_id, pending);

-- Recurring bills / subscriptions / income
create table if not exists public.recurring_series (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  merchant_key text not null,
  display_name text not null,
  cadence text not null check (cadence in ('weekly', 'monthly', 'annual')),
  avg_amount numeric(12, 2) not null,
  last_amount numeric(12, 2) not null,
  currency text not null default 'GBP',
  next_expected_date date,
  kind text not null check (kind in ('bill', 'subscription', 'income')),
  status text not null default 'active' check (status in ('active', 'paused')),
  last_seen_date date,
  occurrence_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, merchant_key, kind)
);

create index if not exists idx_recurring_series_user on public.recurring_series(user_id);
create index if not exists idx_recurring_series_user_status on public.recurring_series(user_id, status);
create index if not exists idx_recurring_series_next_date on public.recurring_series(user_id, next_expected_date);

-- Savings / payoff goals
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  target_amount numeric(18, 2) not null,
  target_date date,
  current_amount numeric(18, 2) not null default 0,
  currency text not null default 'GBP',
  linked_asset_id uuid references public.assets(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_goals_user on public.goals(user_id);
create index if not exists idx_goals_user_status on public.goals(user_id, status);
create index if not exists idx_goals_linked_asset on public.goals(linked_asset_id);

-- Weekly / monthly CFO check-ins
create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  kind text not null check (kind in ('weekly', 'monthly')),
  payload jsonb not null default '{}'::jsonb,
  sent_at timestamptz,
  opened_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_checkins_user_kind_period
  on public.checkins(user_id, kind, period_start, period_end);
create index if not exists idx_checkins_user_period on public.checkins(user_id, period_end desc);
create index if not exists idx_checkins_user_kind on public.checkins(user_id, kind);

-- RLS
alter table public.bank_connections enable row level security;
alter table public.bank_connection_secrets enable row level security;
alter table public.recurring_series enable row level security;
alter table public.goals enable row level security;
alter table public.checkins enable row level security;

-- bank_connection_secrets: intentionally no policies for authenticated users

create policy "Users can view own bank connections" on public.bank_connections for select using (auth.uid() = user_id);
create policy "Users can insert own bank connections" on public.bank_connections for insert with check (auth.uid() = user_id);
create policy "Users can update own bank connections" on public.bank_connections for update using (auth.uid() = user_id);
create policy "Users can delete own bank connections" on public.bank_connections for delete using (auth.uid() = user_id);

create policy "Users can view own recurring series" on public.recurring_series for select using (auth.uid() = user_id);
create policy "Users can insert own recurring series" on public.recurring_series for insert with check (auth.uid() = user_id);
create policy "Users can update own recurring series" on public.recurring_series for update using (auth.uid() = user_id);
create policy "Users can delete own recurring series" on public.recurring_series for delete using (auth.uid() = user_id);

create policy "Users can view own goals" on public.goals for select using (auth.uid() = user_id);
create policy "Users can insert own goals" on public.goals for insert with check (auth.uid() = user_id);
create policy "Users can update own goals" on public.goals for update using (auth.uid() = user_id);
create policy "Users can delete own goals" on public.goals for delete using (auth.uid() = user_id);

create policy "Users can view own checkins" on public.checkins for select using (auth.uid() = user_id);
create policy "Users can insert own checkins" on public.checkins for insert with check (auth.uid() = user_id);
create policy "Users can update own checkins" on public.checkins for update using (auth.uid() = user_id);
create policy "Users can delete own checkins" on public.checkins for delete using (auth.uid() = user_id);
