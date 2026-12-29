// The wallet's tables. Every statement is idempotent, so it runs safely on every cold start.
//
// Money is double-entry: a journal row is one money movement and its entries move cents between
// accounts. Every journal's entries add up to zero, and an account's balance is always the sum of
// its entries; no balance is ever stored on its own.

export const SCHEMA_SQL = `
create table if not exists users (
  id bigserial primary key,
  email text unique,
  handle text not null unique,
  name text not null,
  password_hash text,
  role text not null default 'user' check (role in ('user', 'admin')),
  kind text not null default 'person' check (kind in ('person', 'demo', 'sample')),
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  token_hash text primary key,
  user_id bigint not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists sessions_user on sessions (user_id);

create table if not exists auth_attempts (
  id bigserial primary key,
  ip text not null,
  action text not null,
  at timestamptz not null default now()
);
create index if not exists auth_attempts_recent on auth_attempts (ip, action, at);

create table if not exists accounts (
  id bigserial primary key,
  user_id bigint references users(id),
  kind text not null check (kind in ('main', 'savings', 'funding', 'merchants')),
  currency text not null default 'USD' check (currency = 'USD'),
  unique (user_id, kind)
);
create unique index if not exists accounts_system on accounts (kind) where user_id is null;

create table if not exists journal (
  id bigserial primary key,
  kind text not null check (kind in ('transfer', 'topup', 'spend', 'savings', 'reversal', 'opening', 'salary', 'welcome')),
  title text not null,
  category text not null,
  note text,
  status text not null default 'completed' check (status in ('completed', 'pending', 'reversed')),
  created_by bigint references users(id),
  idempotency_key text,
  paypal_order_id text unique,
  reverses bigint references journal(id) on delete set null,
  flagged boolean not null default false,
  flag_reason text,
  created_at timestamptz not null default now(),
  unique (created_by, idempotency_key)
);
create index if not exists journal_recent on journal (created_at desc, id desc);

create table if not exists entries (
  id bigserial primary key,
  journal_id bigint not null references journal(id) on delete cascade,
  account_id bigint not null references accounts(id),
  amount_cents bigint not null check (amount_cents <> 0)
);
create index if not exists entries_account on entries (account_id, journal_id);
create index if not exists entries_journal on entries (journal_id);

create table if not exists cards (
  user_id bigint primary key references users(id),
  frozen boolean not null default false,
  online boolean not null default true,
  contactless boolean not null default true,
  monthly_limit_cents bigint not null default 150000 check (monthly_limit_cents between 10000 and 1000000),
  updated_at timestamptz not null default now()
);

create table if not exists money_requests (
  id bigserial primary key,
  requester_id bigint not null references users(id),
  payer_id bigint not null references users(id),
  amount_cents bigint not null check (amount_cents > 0),
  note text,
  status text not null default 'pending' check (status in ('pending', 'paid', 'declined', 'cancelled')),
  journal_id bigint references journal(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (requester_id <> payer_id)
);
create index if not exists money_requests_payer on money_requests (payer_id, status);
create index if not exists money_requests_requester on money_requests (requester_id, created_at desc);

create table if not exists app_meta (
  key text primary key,
  value text not null
);
`;
