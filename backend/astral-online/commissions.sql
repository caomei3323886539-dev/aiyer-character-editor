begin;
create schema astral_adc_private;
revoke all on schema astral_adc_private from public, anon, authenticated, service_role;

create table astral_adc_private.events (
  user_id uuid not null references astral_online.accounts(user_id) on delete cascade,
  game_day date not null,
  kind text not null check(kind in ('login','supply','battle','talk')),
  event_key text not null,
  stamina integer not null default 0 check(stamina>=0),
  primary key(user_id,game_day,kind,event_key)
);
create table astral_adc_private.stages (
  threshold integer primary key,
  starstone integer not null,
  inmana integer not null
);
insert into astral_adc_private.stages values
 (20,10,5000),(40,10,10000),(60,20,15000),(80,20,20000),(100,40,30000);
create table astral_adc_private.claims (
  user_id uuid not null references astral_online.accounts(user_id) on delete cascade,
  game_day date not null,
  threshold integer not null references astral_adc_private.stages(threshold),
  primary key(user_id,game_day,threshold)
);

alter table astral_adc_private.events enable row level security;
alter table astral_adc_private.stages enable row level security;
alter table astral_adc_private.claims enable row level security;
revoke all on all tables in schema astral_adc_private from public,anon,authenticated,service_role;

create function astral_adc_private.day_at(p_time timestamptz)
returns date language sql stable set search_path='' as $$
  select ((p_time at time zone astral_sta_private.time_zone())-interval '4 hours')::date
$$;
create function astral_adc_private.unlocked(actor uuid)
returns boolean language sql stable set search_path='' as $$
  select exists (
    select 1 from astral_aal_private.progress p join astral_aal_private.levels l on l.level=10
    where p.user_id=actor and p.xp>=l.total_exp
  ) or exists (select 1 from astral_testing_private.members where user_id=actor)
$$;

-- These hooks only observe successful server-side transactions.
create function astral_adc_private.supply_event()
returns trigger language plpgsql set search_path='' as $$
begin
  if astral_adc_private.unlocked(new.user_id) then
    insert into astral_adc_private.events values(new.user_id,new.game_day,'supply',new.request_id::text,0)
      on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger adc_supply after insert on astral_sta_private.actions
for each row when(new.action in ('noon','evening')) execute function astral_adc_private.supply_event();

create function astral_adc_private.battle_event()
returns trigger language plpgsql set search_path='' as $$
begin
  if astral_adc_private.unlocked(new.user_id) then
    insert into astral_adc_private.events values(new.user_id,astral_adc_private.day_at(clock_timestamp()),'battle',new.battle_id::text,new.cost)
      on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger adc_battle after update of state on astral_sta_private.battles
for each row when(old.state='pending' and new.state='settled' and new.cost>0) execute function astral_adc_private.battle_event();

create function astral_adc_private.talk_event()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.last_talk is null then return new; end if;
  if tg_op='UPDATE' then
    if new.last_talk is not distinct from old.last_talk then return new; end if;
  end if;
  if astral_adc_private.unlocked(new.user_id) then
    insert into astral_adc_private.events values(new.user_id,astral_adc_private.day_at(clock_timestamp()),'talk',new.character_id,0)
      on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger adc_talk after insert or update of last_talk on astral_bond_private.progress
for each row execute function astral_adc_private.talk_event();

create function astral_adc_private.progress_for(actor uuid, day_key date)
returns integer[] language sql stable set search_path='' as $$
  select array[
    least(1,count(*) filter(where kind='login'))::integer,
    least(1,count(*) filter(where kind='supply'))::integer,
    least(60,coalesce(sum(stamina),0))::integer,
    least(1,count(*) filter(where kind='battle'))::integer,
    least(1,count(*) filter(where kind='talk'))::integer
  ] from astral_adc_private.events where user_id=actor and game_day=day_key
$$;

create function public.astral_commissions(p_action text default 'read')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  cycle date:=astral_adc_private.day_at(clock_timestamp());
  current_progress integer[];
  goals constant integer[]:=array[1,1,60,1,1];
  activity integer:=0;
  i integer;
  d date;
  reward astral_adc_private.stages;
  can_enter boolean;
  pending_mail integer;
begin
  if p_action is null or p_action not in ('read','claim','claim_mail') then raise exception 'ADC_INVALID_ACTION' using errcode='22023'; end if;
  perform 1 from astral_online.accounts where user_id=actor and status='active' for update;
  if not found then raise exception 'ACCOUNT_INACTIVE' using errcode='42501'; end if;
  cycle:=astral_adc_private.day_at(clock_timestamp());
  can_enter:=astral_adc_private.unlocked(actor);
  if can_enter then
    insert into astral_adc_private.events values(actor,cycle,'login','login',0) on conflict do nothing;
  end if;
  -- Project all recorded days so crossing 04:00 cannot lose earned EXP or stage rewards.
  for d in select distinct game_day from astral_adc_private.events where user_id=actor order by game_day loop
    current_progress:=astral_adc_private.progress_for(actor,d);
    activity:=0;
    for i in 1..5 loop
      if current_progress[i]>=goals[i] then
        activity:=activity+20;
        perform public.astral_grant_account_xp(actor,'commissions',d||':task:'||i,100);
      end if;
    end loop;
    if activity=100 then perform public.astral_grant_account_xp(actor,'commissions',d||':full',300); end if;
    if can_enter and ((p_action='claim' and d=cycle) or (p_action='claim_mail' and d<cycle)) then
      for reward in select * from astral_adc_private.stages where threshold<=activity order by threshold loop
        insert into astral_adc_private.claims values(actor,d,reward.threshold) on conflict do nothing;
        if found then
          perform astral_wallet_private.post_entry(actor,'starstone',reward.starstone,'adc:'||d||':'||reward.threshold||':star','award');
          perform astral_wallet_private.post_entry(actor,'inmana',reward.inmana,'adc:'||d||':'||reward.threshold||':mana','award');
          if reward.threshold=100 then
            perform public.astral_grant_stamina_supplement(actor,md5('adc:'||d||':100')::uuid,1,1);
          end if;
        end if;
      end loop;
    end if;
  end loop;
  select count(*) into pending_mail from
    (select distinct game_day from astral_adc_private.events where user_id=actor and game_day<cycle) days
    cross join lateral (select astral_adc_private.progress_for(actor,days.game_day) p) scores
    join astral_adc_private.stages s on s.threshold<=
       20*((scores.p[1]>=1)::int+(scores.p[2]>=1)::int+(scores.p[3]>=60)::int+(scores.p[4]>=1)::int+(scores.p[5]>=1)::int)
    where not exists(select 1 from astral_adc_private.claims c
      where c.user_id=actor and c.game_day=days.game_day and c.threshold=s.threshold);
  current_progress:=astral_adc_private.progress_for(actor,cycle);
  activity:=0;
  for i in 1..5 loop
    if current_progress[i]>=goals[i] then activity:=activity+20; end if;
  end loop;
  return jsonb_build_object('schemaVersion',1,'user_id',actor,'unlocked',can_enter,'day',cycle,
    'progress',current_progress,'activity',activity,'pendingMail',pending_mail,
    'claimed',coalesce((select jsonb_agg(threshold order by threshold) from astral_adc_private.claims
      where user_id=actor and game_day=cycle),'[]'::jsonb));
end;
$$;
revoke all on function public.astral_commissions(text) from public,anon,authenticated,service_role;
grant execute on function public.astral_commissions(text) to authenticated;
notify pgrst,'reload schema';
commit;
