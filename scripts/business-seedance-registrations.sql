-- Only server-validated reference keys. No prompts, credentials, URLs or media.
create table if not exists business_seedance_registrations (
  user_id bigint not null,
  account_id uuid not null,
  credential_id uuid not null,
  source_key varchar(60) not null,
  provider_asset_id varchar(200),
  created_at timestamptz not null default now(),
  primary key (user_id, account_id, credential_id, source_key),
  foreign key (credential_id, account_id, user_id)
    references business_credentials(id, account_id, user_id) on delete cascade
);
