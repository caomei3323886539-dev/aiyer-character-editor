-- Wallet V1. Apply to isolated DB first. No balances are seeded by this migration.
begin;
create schema astral_wallet_private;
revoke all on schema astral_wallet_private from public,anon,authenticated,service_role;
create table astral_online.wallet_entries (
  entry_id bigint generated always as identity primary key,
  user_id uuid not null references astral_online.accounts(user_id) on delete cascade,
  currency text not null check (currency in ('inmana','starstone')),
  delta bigint not null check (delta between -999999999999999 and 999999999999999 and delta <> 0),
  balance_after bigint not null check (balance_after between 0 and 999999999999999),
  event_key text not null check (event_key ~ '^[a-zA-Z0-9:_-]{8,100}$'),
  reason text not null check (reason in ('award','spend','adjustment')),
  created_at timestamptz not null default clock_timestamp(),
  unique(user_id,event_key)
);
create index wallet_entries_account_latest on astral_online.wallet_entries(user_id,entry_id desc);
create index wallet_entries_currency_latest on astral_online.wallet_entries(user_id,currency,entry_id desc);
alter table astral_online.wallet_entries enable row level security;
revoke all on astral_online.wallet_entries from public,anon,authenticated,service_role;
revoke all on sequence astral_online.wallet_entries_entry_id_seq from public,anon,authenticated,service_role;
grant select (entry_id,user_id,currency,delta,balance_after,reason,created_at) on astral_online.wallet_entries to authenticated;
create policy wallet_entries_self on astral_online.wallet_entries for select to authenticated
using (user_id=(select auth.uid()) and exists(select 1 from astral_online.accounts a where a.user_id=wallet_entries.user_id and a.status='active'));

create function public.astral_wallet() returns jsonb
language sql stable security invoker set search_path='' as $$
select jsonb_build_object('schema',1,'balances',jsonb_build_object(
 'inmana',coalesce((select e.balance_after from astral_online.wallet_entries e where e.user_id=a.user_id and e.currency='inmana' order by e.entry_id desc limit 1),0)::text,
 'starstone',coalesce((select e.balance_after from astral_online.wallet_entries e where e.user_id=a.user_id and e.currency='starstone' order by e.entry_id desc limit 1),0)::text
), 'entries',coalesce((
 select jsonb_agg(jsonb_build_object('currency',x.currency,'delta',x.delta::text,'reason',x.reason,'createdAt',x.created_at) order by x.entry_id desc)
 from (select e.entry_id,e.currency,e.delta,e.reason,e.created_at from astral_online.wallet_entries e where e.user_id=a.user_id order by e.entry_id desc limit 20) x
),'[]'::jsonb))
from astral_online.accounts a where a.user_id=(select auth.uid()) and a.status='active'
$$;
revoke all on function public.astral_wallet() from public,anon,authenticated,service_role;
grant execute on function public.astral_wallet() to authenticated;

-- Private transaction primitive. No service, client, or issuer grant in V1.
create function astral_wallet_private.post_entry(p_user uuid,p_currency text,p_delta bigint,p_event text,p_reason text)
returns bigint language plpgsql security invoker set search_path='' as $$
declare prev astral_online.wallet_entries%rowtype; prior bigint; next_amount bigint; active_status text;
begin
 if p_user is null or p_currency is null or p_currency not in ('inmana','starstone') or
    p_delta is null or p_delta=0 or p_delta not between -999999999999999 and 999999999999999 or
    p_event is null or p_event !~ '^[a-zA-Z0-9:_-]{8,100}$' or
    p_reason is null or p_reason not in ('award','spend','adjustment') or
    (p_reason='award' and p_delta<0) or (p_reason='spend' and p_delta>0) then
  raise exception 'WALLET_INVALID_ENTRY' using errcode='22023';
 end if;
 -- Lock first, then read a fresh statement snapshot after any concurrent writer.
 if current_setting('transaction_isolation') <> 'read committed' then
  raise exception 'WALLET_READ_COMMITTED_REQUIRED' using errcode='25000';
 end if;
 select a.status into active_status from astral_online.accounts a where a.user_id=p_user for update;
 if active_status is distinct from 'active' then raise exception 'WALLET_INACTIVE_ACCOUNT' using errcode='42501'; end if;
 select * into prev from astral_online.wallet_entries e where e.user_id=p_user and e.event_key=p_event;
 if found then
  if prev.currency<>p_currency or prev.delta<>p_delta or prev.reason<>p_reason then
   raise exception 'WALLET_EVENT_CONFLICT' using errcode='23505';
  end if;
  return prev.balance_after;
 end if;
 select e.balance_after into prior from astral_online.wallet_entries e where e.user_id=p_user and e.currency=p_currency order by e.entry_id desc limit 1;
 next_amount:=coalesce(prior,0)+p_delta;
 if next_amount<0 then raise exception 'WALLET_INSUFFICIENT_BALANCE' using errcode='22023'; end if;
 if next_amount>999999999999999 then raise exception 'WALLET_BALANCE_LIMIT' using errcode='22023'; end if;
 insert into astral_online.wallet_entries(user_id,currency,delta,balance_after,event_key,reason)
 values(p_user,p_currency,p_delta,next_amount,p_event,p_reason);
 return next_amount;
end;
$$;
revoke all on function astral_wallet_private.post_entry(uuid,text,bigint,text,text) from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
