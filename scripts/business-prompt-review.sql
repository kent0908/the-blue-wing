-- Grants are assigned explicitly by user ID. No administrator is enrolled automatically.
create table if not exists business_prompt_reviewers (
  user_id bigint primary key references users(id) on delete cascade
);
create table if not exists business_prompt_attempts (
  id uuid primary key,
  account_id uuid not null,
  user_id bigint not null,
  source text not null check (source in ('sand','siraya')),
  client_request_id text,
  provider_id text,
  model text,
  prompt text,
  negative_prompt text,
  status text not null,
  reason text,
  created_at timestamptz not null default now(),
  foreign key (account_id,user_id) references business_accounts(id,user_id)
);
alter table business_prompt_attempts add column if not exists risk_category text check (risk_category in ('minors','drugs'));
alter table business_generations add column if not exists risk_category text check (risk_category in ('minors','drugs'));
create index if not exists business_prompt_attempts_account_date on business_prompt_attempts(account_id,created_at desc);
create index if not exists business_prompt_attempts_client on business_prompt_attempts(client_request_id);
create index if not exists business_prompt_attempts_provider on business_prompt_attempts(provider_id);
