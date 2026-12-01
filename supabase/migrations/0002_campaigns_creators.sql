-- Multi-campaign + creator bank. A creator (unique email) can be invited to many campaigns;
-- each invitation links one creator to one campaign.

create table if not exists creators (
  id uuid primary key,
  code text not null,
  name text not null,
  email text not null unique,
  niche text not null default '',
  city text not null default '',
  platform text not null default '',
  handle text not null default '',
  followers int,
  standard_fee int not null check (standard_fee > 0),
  max_fee int not null check (max_fee >= standard_fee),
  tags jsonb not null default '[]',
  notes text not null default '',
  source text not null default 'manual' check (source in ('roster','manual','import','sample')),
  is_sample boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create table if not exists campaigns (
  id uuid primary key,
  name text not null unique,
  product text not null default '',
  deliverables text not null default '',
  post_deadline text not null default '',
  manager_email text not null,
  budget_inr int,
  is_sample boolean not null default false,
  created_at timestamptz not null
);

alter table invitations add column if not exists campaign_id uuid references campaigns(id);
alter table invitations add column if not exists creator_ref uuid references creators(id);
create index if not exists invitations_campaign_idx on invitations (campaign_id);
create index if not exists invitations_creator_idx on invitations (creator_ref);

alter table creators enable row level security;
alter table campaigns enable row level security;
