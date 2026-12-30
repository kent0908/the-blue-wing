-- Business-only favorites and revocable direct grants. No copies of media or API keys.
create table if not exists business_studio_favorites (
  account_id uuid not null references business_accounts(id) on delete cascade,
  item text not null check (length(item) between 1 and 48),
  created_at timestamptz not null default now(),
  primary key (account_id,item)
);
create table if not exists business_studio_shares (
  id uuid primary key,
  asset_id uuid not null references business_asset_uploads(id) on delete cascade,
  owner_id uuid not null references business_accounts(id) on delete cascade,
  recipient_id uuid not null references business_accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (owner_id<>recipient_id),
  unique(asset_id,recipient_id)
);
create index if not exists studio_shares_recipient on business_studio_shares(recipient_id,created_at desc);
create index if not exists studio_shares_owner on business_studio_shares(owner_id,created_at desc);
