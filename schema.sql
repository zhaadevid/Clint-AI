-- =============================================================================
-- Clint AI — Supabase PostgreSQL Schema (Hardened RLS + Salted Password Vault)
-- =============================================================================
-- Architecture:
--   * Authentication: Firebase Auth (projectId: clint-92812) — Firebase hashes
--     and salts user passwords automatically with per-user salted scrypt.
--   * Optional Local Credential Vault: `public.user_credentials` stores
--     server-derived scrypt password hashes + unique 32-byte random salt per
--     user (never plaintext). Access is restricted strictly to `service_role`.
--   * Database: Supabase PostgreSQL
--   * Access Boundary: Server verifies Firebase ID Token (RS256 via Google JWKS)
--     before calling Supabase using SUPABASE_SERVICE_ROLE_KEY (server-only).
--   * Row Level Security (RLS) is ENABLED on every table with ZERO anonymous
--     public access.
-- =============================================================================

create extension if not exists pgcrypto;

-- Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. User Profiles (keyed by Firebase Auth UID)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id text primary key check (char_length(id) between 1 and 128),
  email text not null unique check (char_length(email) between 3 and 254),
  display_name text not null default '' check (char_length(display_name) <= 120),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 2048),
  role text not null default 'user' check (role in ('user', 'admin')),
  provider_id text not null default 'firebase' check (char_length(provider_id) <= 64),
  email_verified boolean not null default false,
  last_login_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
revoke all on public.profiles from anon;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (id = (auth.jwt() ->> 'sub'));

drop policy if exists "profiles_update_own_safe" on public.profiles;
create policy "profiles_update_own_safe"
  on public.profiles
  for update
  to authenticated
  using (id = (auth.jwt() ->> 'sub'))
  with check (
    id = (auth.jwt() ->> 'sub')
    and role = 'user'
  );

-- -----------------------------------------------------------------------------
-- 2. User Credentials Vault (Salted scrypt Password Hashes — Server-Only)
-- -----------------------------------------------------------------------------
create table if not exists public.user_credentials (
  user_id text primary key references public.profiles(id) on delete cascade,
  email text not null unique check (char_length(email) between 3 and 254),
  password_hash text not null check (char_length(password_hash) between 64 and 512),
  password_salt text not null check (char_length(password_salt) between 32 and 128),
  hash_algorithm text not null default 'scrypt-v1' check (hash_algorithm in ('scrypt-v1')),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  password_updated_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_user_credentials_updated_at on public.user_credentials;
create trigger trg_user_credentials_updated_at
  before update on public.user_credentials
  for each row execute function public.set_updated_at();

alter table public.user_credentials enable row level security;
revoke all on public.user_credentials from anon;
revoke all on public.user_credentials from authenticated;
-- Intentionally NO client policies: only server service_role can read/write password hashes.

-- -----------------------------------------------------------------------------
-- 3. Resource Ownership Registry (Prevents Cross-User IDOR on task_id / memory)
-- -----------------------------------------------------------------------------
create table if not exists public.user_resources (
  id uuid primary key default gen_random_uuid(),
  resource_type text not null check (resource_type in ('workspace', 'memory', 'voice_clone')),
  resource_id text not null check (char_length(resource_id) between 1 and 160),
  user_id text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  unique (resource_type, resource_id)
);

create index if not exists idx_user_resources_user
  on public.user_resources (user_id, resource_type);

alter table public.user_resources enable row level security;
revoke all on public.user_resources from anon;

drop policy if exists "user_resources_select_own" on public.user_resources;
create policy "user_resources_select_own"
  on public.user_resources
  for select
  to authenticated
  using (user_id = (auth.jwt() ->> 'sub'));

-- Inserts/deletes performed by server service_role only.

-- -----------------------------------------------------------------------------
-- 4. Conversations
-- -----------------------------------------------------------------------------
create table if not exists public.conversations (
  id text primary key check (char_length(id) between 1 and 128),
  user_id text not null references public.profiles(id) on delete cascade,
  title text not null default 'Percakapan Baru' check (char_length(title) <= 200),
  app_type text not null default 'Web App' check (app_type in ('Web App', 'Mobile App')),
  mode text not null default 'task' check (mode in ('task', 'chat')),
  is_archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_conversations_user_updated
  on public.conversations (user_id, updated_at desc);

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

alter table public.conversations enable row level security;
revoke all on public.conversations from anon;

drop policy if exists "conversations_owner_all" on public.conversations;
create policy "conversations_owner_all"
  on public.conversations
  for all
  to authenticated
  using (user_id = (auth.jwt() ->> 'sub'))
  with check (user_id = (auth.jwt() ->> 'sub'));

-- -----------------------------------------------------------------------------
-- 5. Messages
-- -----------------------------------------------------------------------------
create table if not exists public.messages (
  id text primary key check (char_length(id) between 1 and 128),
  conversation_id text not null references public.conversations(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null default '' check (char_length(content) <= 200000),
  thought text check (thought is null or char_length(thought) <= 100000),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_messages_conversation_created
  on public.messages (conversation_id, created_at asc);

create index if not exists idx_messages_user_created
  on public.messages (user_id, created_at desc);

alter table public.messages enable row level security;
revoke all on public.messages from anon;

drop policy if exists "messages_owner_all" on public.messages;
create policy "messages_owner_all"
  on public.messages
  for all
  to authenticated
  using (user_id = (auth.jwt() ->> 'sub'))
  with check (user_id = (auth.jwt() ->> 'sub'));

-- -----------------------------------------------------------------------------
-- 6. Workspace Projects
-- -----------------------------------------------------------------------------
create table if not exists public.workspace_projects (
  id uuid primary key default gen_random_uuid(),
  task_id text not null unique check (char_length(task_id) between 1 and 128),
  user_id text not null references public.profiles(id) on delete cascade,
  conversation_id text references public.conversations(id) on delete set null,
  project_slug text unique check (project_slug is null or project_slug ~ '^[a-z0-9_-]{8,64}$'),
  title text not null default 'Proyek Baru' check (char_length(title) <= 200),
  app_type text not null default 'Web App' check (app_type in ('Web App', 'Mobile App')),
  file_count integer not null default 0 check (file_count >= 0),
  is_published boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workspace_projects_user_updated
  on public.workspace_projects (user_id, updated_at desc);

drop trigger if exists trg_workspace_projects_updated_at on public.workspace_projects;
create trigger trg_workspace_projects_updated_at
  before update on public.workspace_projects
  for each row execute function public.set_updated_at();

alter table public.workspace_projects enable row level security;
revoke all on public.workspace_projects from anon;

drop policy if exists "workspace_projects_owner_all" on public.workspace_projects;
create policy "workspace_projects_owner_all"
  on public.workspace_projects
  for all
  to authenticated
  using (user_id = (auth.jwt() ->> 'sub'))
  with check (user_id = (auth.jwt() ->> 'sub'));

-- -----------------------------------------------------------------------------
-- 7. Context Limit Usage (1M Token / 12-Hour Reset Window)
-- -----------------------------------------------------------------------------
create table if not exists public.user_context_usage (
  user_id text primary key references public.profiles(id) on delete cascade,
  window_start timestamptz not null default timezone('utc', now()),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  reasoning_tokens integer not null default 0 check (reasoning_tokens >= 0),
  cached_input_tokens integer not null default 0 check (cached_input_tokens >= 0),
  max_tokens integer not null default 1000000 check (max_tokens > 0),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_user_context_usage_updated_at on public.user_context_usage;
create trigger trg_user_context_usage_updated_at
  before update on public.user_context_usage
  for each row execute function public.set_updated_at();

alter table public.user_context_usage enable row level security;
revoke all on public.user_context_usage from anon;

drop policy if exists "context_usage_select_own" on public.user_context_usage;
create policy "context_usage_select_own"
  on public.user_context_usage
  for select
  to authenticated
  using (user_id = (auth.jwt() ->> 'sub'));

-- Updates performed server-side only to prevent client-side quota tampering.

-- -----------------------------------------------------------------------------
-- 8. Rate Limit Buckets (Server-Side Write Only)
-- -----------------------------------------------------------------------------
create table if not exists public.rate_limit_buckets (
  bucket_key text primary key check (char_length(bucket_key) between 1 and 200),
  hit_count integer not null default 0 check (hit_count >= 0),
  window_reset_at timestamptz not null,
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.rate_limit_buckets enable row level security;
revoke all on public.rate_limit_buckets from anon;
revoke all on public.rate_limit_buckets from authenticated;

-- -----------------------------------------------------------------------------
-- 9. Security & Auth Audit Logs (Server-Side Write Only)
-- -----------------------------------------------------------------------------
create table if not exists public.security_audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id text references public.profiles(id) on delete set null,
  event_type text not null check (char_length(event_type) between 1 and 80),
  ip_hash text check (ip_hash is null or char_length(ip_hash) <= 128),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_security_audit_logs_created
  on public.security_audit_logs (created_at desc);

alter table public.security_audit_logs enable row level security;
revoke all on public.security_audit_logs from anon;
revoke all on public.security_audit_logs from authenticated;

-- -----------------------------------------------------------------------------
-- 10. Billing Orders (QRIS Live + SHA-256 Encrypted Payload & Integrity Hash)
-- -----------------------------------------------------------------------------
create table if not exists public.billing_orders (
  order_id text primary key check (order_id ~ '^CLINT-[0-9]{10}$'),
  user_id text not null check (char_length(user_id) between 1 and 128),
  user_uid_sha256 text not null check (char_length(user_uid_sha256) = 64),
  email_sha256 text check (email_sha256 is null or char_length(email_sha256) = 64),
  plan_id text not null default 'clint_pro_monthly' check (plan_id in ('clint_pro_monthly')),
  payment_method text not null default 'Qris' check (payment_method in ('Qris')),
  nominal integer not null default 50000 check (nominal = 50000),
  admin_fee integer not null default 1500 check (admin_fee = 1500),
  total_amount integer not null default 51500 check (total_amount = 51500),
  status text not null default 'pending' check (status in ('pending', 'success', 'expired', 'failed')),
  provider text not null default 'buatqris' check (provider in ('buatqris')),
  provider_tx_sha256 text check (provider_tx_sha256 is null or char_length(provider_tx_sha256) = 64),
  provider_tx_enc text,
  qr_url_enc text,
  qris_image_enc text,
  payment_url_enc text,
  payload_sha256 text not null check (char_length(payload_sha256) = 64),
  integrity_sha256 text not null check (char_length(integrity_sha256) = 64),
  paid_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_billing_orders_user_created
  on public.billing_orders (user_id, created_at desc);

create unique index if not exists idx_billing_orders_provider_tx_sha256
  on public.billing_orders (provider_tx_sha256)
  where provider_tx_sha256 is not null;

drop trigger if exists trg_billing_orders_updated_at on public.billing_orders;
create trigger trg_billing_orders_updated_at
  before update on public.billing_orders
  for each row execute function public.set_updated_at();

alter table public.billing_orders enable row level security;
revoke all on public.billing_orders from anon;
revoke insert, update, delete on public.billing_orders from authenticated;

drop policy if exists "billing_orders_select_own" on public.billing_orders;
create policy "billing_orders_select_own"
  on public.billing_orders
  for select
  to authenticated
  using (user_id = (auth.jwt() ->> 'sub'));

-- -----------------------------------------------------------------------------
-- 11. User Subscriptions (Server-Enforced Plan & 3M Context Window)
-- -----------------------------------------------------------------------------
create table if not exists public.user_subscriptions (
  user_id text primary key check (char_length(user_id) between 1 and 128),
  user_uid_sha256 text not null check (char_length(user_uid_sha256) = 64),
  plan_id text not null default 'clint_pro_monthly' check (plan_id in ('clint_pro_monthly')),
  status text not null default 'active' check (status in ('active', 'expired')),
  last_order_id text not null references public.billing_orders(order_id) on delete restrict,
  max_context_tokens integer not null default 3000000 check (max_context_tokens in (1000000, 3000000)),
  activated_at timestamptz not null,
  expires_at timestamptz not null,
  integrity_sha256 text not null check (char_length(integrity_sha256) = 64),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_user_subscriptions_expires
  on public.user_subscriptions (status, expires_at);

drop trigger if exists trg_user_subscriptions_updated_at on public.user_subscriptions;
create trigger trg_user_subscriptions_updated_at
  before update on public.user_subscriptions
  for each row execute function public.set_updated_at();

alter table public.user_subscriptions enable row level security;
revoke all on public.user_subscriptions from anon;
revoke insert, update, delete on public.user_subscriptions from authenticated;

drop policy if exists "user_subscriptions_select_own" on public.user_subscriptions;
create policy "user_subscriptions_select_own"
  on public.user_subscriptions
  for select
  to authenticated
  using (user_id = (auth.jwt() ->> 'sub'));

-- -----------------------------------------------------------------------------
-- 12. Explicit Server Role Privileges (Fixes 42501 for service_role ONLY)
--     anon remains completely revoked; client writes remain blocked by RLS.
-- -----------------------------------------------------------------------------
grant usage on schema public to service_role;
grant select, insert, update, delete on
  public.profiles,
  public.user_credentials,
  public.user_resources,
  public.conversations,
  public.messages,
  public.workspace_projects,
  public.user_context_usage,
  public.rate_limit_buckets,
  public.security_audit_logs,
  public.billing_orders,
  public.user_subscriptions
to service_role;
grant usage, select on all sequences in schema public to service_role;


