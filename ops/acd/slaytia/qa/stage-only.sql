-- Apply only to the dedicated Singapore staging project, never production.
begin;
create table public.astral_slaytia_r2_qa (
 user_id uuid primary key references auth.users(id) on delete cascade,
 request_id uuid not null unique,
 index smallint not null default 0 check (index between 0 and 6),
 resumed boolean not null default false,
 expires_at timestamptz not null default now()+interval '7 days'
);
alter table public.astral_slaytia_r2_qa enable row level security;
revoke all on table public.astral_slaytia_r2_qa from public,anon,authenticated;
grant select,insert,update on table public.astral_slaytia_r2_qa to service_role;
commit;
