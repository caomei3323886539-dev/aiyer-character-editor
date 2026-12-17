begin;
create table astral_sta_private.mail_claims (
  user_id uuid not null references astral_online.accounts(user_id) on delete cascade,
  mail_id text not null,
  claimed_at timestamptz not null default now(),
  primary key(user_id,mail_id)
);

create function public.astral_stamina_mail(p_claim boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  campaign constant text:='stamina-supply-v1';
  issued boolean;
  tier_number integer;
begin
  perform 1 from astral_online.accounts where user_id=actor and status='active' for update;
  if not found then raise exception 'ACCOUNT_INACTIVE' using errcode='42501'; end if;
  if p_claim then
    insert into astral_sta_private.mail_claims(user_id,mail_id) values(actor,campaign)
    on conflict do nothing;
    if found then
      for tier_number in 1..3 loop
        perform public.astral_grant_stamina_supplement(actor,md5('mail:'||campaign||':'||tier_number)::uuid,tier_number,1);
      end loop;
    end if;
  end if;
  select exists(select 1 from astral_sta_private.mail_claims where user_id=actor and mail_id=campaign) into issued;
  return jsonb_build_object('schemaVersion',1,'user_id',actor,'mailId',campaign,'claimed',issued);
end;
$$;
revoke all on function public.astral_stamina_mail(boolean) from public,anon,authenticated,service_role;
grant execute on function public.astral_stamina_mail(boolean) to authenticated;

create function astral_sta_private.prologue_drop()
returns trigger language plpgsql set search_path='' as $$
begin
  perform public.astral_grant_stamina_supplement(new.user_id,md5('prologue:'||new.event_key)::uuid,1,1);
  return new;
end;
$$;
-- XP writers must obtain the exclusive account lock before updating progression and firing reward hooks.
-- The prologue RPC already does so.
create trigger stamina_drop_prologue after insert on astral_aal_private.grants
for each row when (new.source='prologue' and new.event_key in ('chapter-1','chapter-2','chapter-3'))
execute function astral_sta_private.prologue_drop();

-- Preserve first-clear rewards for accounts that completed these chapters before launch.
do $$
declare r record;
begin
 for r in select g.user_id,g.event_key from astral_aal_private.grants g
   join astral_online.accounts a using(user_id)
   where a.status='active' and g.source='prologue' and g.event_key in ('chapter-1','chapter-2','chapter-3')
   order by g.user_id,g.event_key
 loop
   perform public.astral_grant_stamina_supplement(r.user_id,md5('prologue:'||r.event_key)::uuid,1,1);
 end loop;
end $$;

create function astral_sta_private.battle_drop()
returns trigger language plpgsql set search_path='' as $$
declare drop_tier integer;
begin
  drop_tier:=case new.kind when 'hunt' then 1 when 'elite_hunt' then 2 when 'boss' then 3 end;
  if drop_tier is not null then
    perform public.astral_grant_stamina_supplement(new.user_id,md5('battle:'||new.battle_id)::uuid,drop_tier,1);
  end if;
  return new;
end;
$$;
create trigger stamina_drop_battle after update of state on astral_sta_private.battles
for each row when (old.state='pending' and new.state='settled')
execute function astral_sta_private.battle_drop();
notify pgrst,'reload schema';
commit;
