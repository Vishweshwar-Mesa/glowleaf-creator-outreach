-- Glowleaf Creator Outreach: initial schema. Run once in the Supabase SQL editor.
-- All access is server-side with the service-role key; RLS is enabled with no policies,
-- so the anon key can read nothing.

create table if not exists settings (
  key text primary key,
  value jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists uploads (
  id uuid primary key,
  idempotency_key text not null unique,                 -- G-f
  created_at timestamptz not null,
  accepted boolean not null,
  errors jsonb not null default '[]',
  warnings jsonb not null default '[]',
  manager_emails jsonb not null default '[]',
  invitation_count int not null default 0,
  summary_sent_at timestamptz
);

create table if not exists invitations (
  id uuid primary key,
  upload_id uuid not null references uploads(id),
  invite_id text not null,
  creator_id text not null,
  creator_name text not null,
  creator_email text not null,
  niche text not null default '',
  standard_fee int not null check (standard_fee > 0),
  max_fee int not null check (max_fee >= standard_fee),
  campaign text not null,
  deliverables text not null,
  post_deadline text not null,
  manager_email text not null,
  status text not null check (status in ('INVITED','COUNTERED','CLARIFYING','CONFIRMED','DECLINED','NO_RESPONSE','ESCALATED')),
  offered_fee int not null,
  agreed_fee int,
  counter_count int not null default 0 check (counter_count between 0 and 1),               -- G-c
  clarification_count int not null default 0 check (clarification_count between 0 and 1),   -- G-c
  reminder_count int not null default 0 check (reminder_count between 0 and 1),             -- G-c
  opted_out boolean not null default false,
  escalation_reason text,
  last_outbound_at timestamptz,
  last_inbound_at timestamptz,
  created_at timestamptz not null,
  closed_at timestamptz,
  version int not null default 0,
  unique (upload_id, invite_id),
  check (offered_fee <= max_fee),                                                          -- G-a
  check (agreed_fee is null or agreed_fee <= max_fee)                                      -- G-a
);
create index if not exists invitations_invite_id_idx on invitations (invite_id, created_at desc);

create table if not exists emails (
  id uuid primary key,
  idempotency_key text not null unique,                 -- G-f
  upload_id uuid,
  invitation_id uuid references invitations(id),
  invite_id text,
  kind text not null,
  to_addr text not null,
  subject text not null,
  body text not null,
  mode text not null,
  status text not null,
  provider_id text,
  error text,
  created_at timestamptz not null
);
create index if not exists emails_created_idx on emails (created_at);
create index if not exists emails_invitation_idx on emails (invitation_id);

create table if not exists replies (
  id uuid primary key,
  dedupe_key text not null unique,
  invitation_id uuid not null references invitations(id),
  invite_id text not null,
  from_addr text,
  body text not null,
  label jsonb,
  labeler text not null,
  decision text not null,
  created_at timestamptz not null
);

create table if not exists ai_calls (                   -- G-i
  id uuid primary key,
  model text not null,
  input_tokens int not null,
  output_tokens int not null,
  cost_inr numeric(12,4) not null,
  ok boolean not null,
  invitation_id uuid,
  created_at timestamptz not null
);
create index if not exists ai_calls_created_idx on ai_calls (created_at);

create table if not exists corrections (                -- G-k
  id uuid primary key,
  invitation_id uuid not null references invitations(id),
  invite_id text not null,
  from_status text not null,
  correct_status text not null,
  note text not null default '',
  created_at timestamptz not null
);

create table if not exists suppressions (               -- G-d
  email text primary key,
  reason text not null,
  created_at timestamptz not null
);

create table if not exists events (
  id uuid primary key,
  invitation_id uuid,
  upload_id uuid,
  type text not null,
  detail jsonb not null default '{}',
  created_at timestamptz not null
);

alter table settings enable row level security;
alter table uploads enable row level security;
alter table invitations enable row level security;
alter table emails enable row level security;
alter table replies enable row level security;
alter table ai_calls enable row level security;
alter table corrections enable row level security;
alter table suppressions enable row level security;
alter table events enable row level security;
