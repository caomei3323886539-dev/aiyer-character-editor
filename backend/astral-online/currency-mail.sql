-- Install after the account, wallet and material inventory gate migrations.
-- Operators enqueue through the restricted database plane, never the player API.
begin;

create schema if not exists astral_mail_private;
revoke all on schema astral_mail_private from public, anon, authenticated, service_role;

create table if not exists astral_mail_private.currency_mail (
  user_id uuid not null references astral_online.accounts(user_id),
  id uuid not null,
  subject text not null check (char_length(btrim(subject)) between 1 and 100),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  amount bigint not null check (amount between 1 and 999999999999999),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  primary key (user_id, id)
);
alter table astral_mail_private.currency_mail enable row level security;
revoke all on astral_mail_private.currency_mail from public, anon, authenticated, service_role;
create index if not exists currency_mail_inbox_order
  on astral_mail_private.currency_mail (user_id, (claimed_at is null) desc, created_at desc, id);

create or replace function public.astral_currency_mail(p_ids uuid[] default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  actor uuid;
  item record;
  wanted integer;
begin
  actor:=auth.uid();
  -- Shared gate requires a confirmed active account and verifies the current device session.
  perform astral_inventory_gate.read_materials();
  if actor is null then raise exception 'MAIL_ACCESS_DENIED' using errcode='42501'; end if;
  if p_ids is not null then
    wanted:=cardinality(p_ids);
    if wanted not between 1 and 100
      or (select count(distinct id) from unnest(p_ids) ids(id))<>wanted
      then raise exception 'MAIL_INVALID_REQUEST' using errcode='22023'; end if;
    perform 1 from astral_online.accounts where user_id=actor and status='active' for update;
    if not found then raise exception 'MAIL_ACCESS_DENIED' using errcode='42501'; end if;
    -- Recheck after waiting for the account lock.
    perform astral_inventory_gate.read_materials();
    if (select count(*) from astral_mail_private.currency_mail where user_id=actor and id=any(p_ids))<>wanted
      then raise exception 'MAIL_NOT_FOUND' using errcode='22023'; end if;
    for item in select id,amount from astral_mail_private.currency_mail
      where user_id=actor and id=any(p_ids) and claimed_at is null order by id for update
    loop
      perform astral_wallet_private.post_entry(actor,'inmana',item.amount,'currency-mail:'||item.id::text,'award');
      update astral_mail_private.currency_mail set claimed_at=statement_timestamp()
        where user_id=actor and id=item.id;
    end loop;
  end if;
  return jsonb_build_object('schemaVersion',1,'user_id',actor,'messages',
    coalesce((select jsonb_agg(jsonb_build_object(
      'id',m.id,'subject',m.subject,'body',m.body,'amount',m.amount,'claimed',m.claimed_at is not null
    ) order by (m.claimed_at is null) desc,m.created_at desc,m.id)
    from (select id,subject,body,amount,created_at,claimed_at
      from astral_mail_private.currency_mail where user_id=actor
      order by (claimed_at is null) desc,created_at desc,id limit 100) m),'[]'::jsonb));
end
$$;
revoke all on function public.astral_currency_mail(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.astral_currency_mail(uuid[]) to authenticated;
commit;
