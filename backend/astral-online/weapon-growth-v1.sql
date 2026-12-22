begin;

-- Apply to a test database first. The release process must explicitly activate
-- the catalog entry after ID, artwork, and the weapon-specific design are approved.
create schema astral_weapon_private;
revoke all on schema astral_weapon_private from public,anon,authenticated,service_role;
create table astral_weapon_private.catalog (
 weapon_id text primary key, revision integer not null check(revision>0),
 stars integer not null check(stars in (4,5)), character_id text not null,
 enabled boolean not null default false,
 package_hash text check(package_hash ~ '^[a-f0-9]{64}$'),
 check(not enabled or package_hash is not null)
);
insert into astral_weapon_private.catalog(weapon_id,revision,stars,character_id)
 values ('W0001',1,5,'CHR-900001');
create table astral_weapon_private.inventory (
 user_id uuid not null references astral_online.accounts(user_id) on delete cascade,
 weapon_id text not null references astral_weapon_private.catalog,
 level integer not null default 1 check(level between 1 and 50),
 stage integer not null default 0 check(stage between 0 and 2),
 xp integer not null default 0 check(xp>=0),
 equipped boolean not null default false,
 revision integer not null default 0 check(revision>=0),
 primary key(user_id,weapon_id),
 check(level<=30+stage*10)
);
create unique index weapon_inventory_one_equipped on astral_weapon_private.inventory(user_id) where equipped;
create table astral_weapon_private.receipt (
 user_id uuid not null references astral_online.accounts(user_id) on delete cascade,
 request_id uuid not null, input jsonb not null, result jsonb not null,
 primary key(user_id,request_id)
);
alter table astral_weapon_private.catalog enable row level security;
alter table astral_weapon_private.inventory enable row level security;
alter table astral_weapon_private.receipt enable row level security;

create function astral_weapon_private.required(l integer,s integer) returns integer
 language sql immutable strict set search_path='' as $$
 select (case when l<=10 then l*100
   when l<=20 then 1000+(l-10)*200 when l<=29 then 3000+(l-20)*300
   when l<=39 then 6000+(l-30)*500 else 11000+(l-40)*1000 end)
   *case when s=5 then 5 else 4 end/5
$$;

create function public.astral_weapon_growth(p_action text default 'read',p_request uuid default null,
 p_expected integer default null,p_stones jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid;
 def astral_weapon_private.catalog%rowtype;
 owned astral_weapon_private.inventory%rowtype;
 prior astral_weapon_private.receipt%rowtype;
 args jsonb;
 result jsonb;
 changes jsonb:='{}';
 entry record;
 eligible boolean;
 active_character boolean;
 cap integer;
 points integer:=0;
 amount integer;
 coins integer:=0;
 need integer;
 reason text;
begin
 perform astral_inventory_gate.read_materials();
 actor:=auth.uid();
 if p_action is null or p_action not in ('read','claim','train','ascend','equip','unequip') then
  raise exception 'WEAPON_INVALID_REQUEST';
 end if;
 perform 1 from astral_online.accounts where user_id=actor and status='active' for update;
 if not found then raise exception 'WEAPON_NOT_OWNED' using errcode='42501';end if;
 select * into strict def from astral_weapon_private.catalog where weapon_id='W0001';
 if not def.enabled or not exists(select 1 from astral_release_private.equipment_feed_candidates f
  where f.equipment_id=def.weapon_id and f.revision=def.revision and f.package_hash=def.package_hash) then
  if p_action<>'read' then raise exception 'WEAPON_NOT_OPEN';end if;
  return jsonb_build_object('schemaVersion',1,'user_id',actor,'enabled',false);
 end if;
 select exists(select 1 from astral_online.player_characters p
  join astral_online.characters c using(character_id)
  where p.user_id=actor and p.character_id=def.character_id and c.status='published'
    and c.published_at<=clock_timestamp()) into active_character;
 select active_character and exists(select 1 from astral_bond_private.progress b
   join astral_bond_private.levels l on l.level=20 and b.xp>=l.xp
   where b.user_id=actor and b.character_id=def.character_id) into eligible;
 select * into owned from astral_weapon_private.inventory
  where user_id=actor and weapon_id=def.weapon_id;
 if p_action<>'read' then
  if p_request is null or (p_action<>'train' and p_stones is not null) then
   raise exception 'WEAPON_INVALID_REQUEST';
  end if;
  args:=jsonb_build_object('action',p_action,'expected',p_expected,'stones',p_stones);
  select * into prior from astral_weapon_private.receipt where user_id=actor and request_id=p_request;
  if found then
   if prior.input is distinct from args then raise exception 'WEAPON_REQUEST_CONFLICT';end if;
   return prior.result;
  end if;
  if not active_character then raise exception 'WEAPON_NOT_OWNED';end if;
  if p_action='claim' then
   if owned.weapon_id is not null then raise exception 'WEAPON_ALREADY_CLAIMED';end if;
   if not eligible then raise exception 'WEAPON_BOND_REQUIRED';end if;
   insert into astral_weapon_private.inventory(user_id,weapon_id) values(actor,def.weapon_id) returning * into owned;
  else
   if owned.weapon_id is null then raise exception 'WEAPON_NOT_OWNED';end if;
   if p_expected is distinct from owned.revision then raise exception 'WEAPON_STALE';end if;
   cap:=30+owned.stage*10;
   if p_action='train' then
    if owned.level>=cap then raise exception 'WEAPON_LEVEL_CAP';end if;
    if jsonb_typeof(p_stones) is distinct from 'object' or p_stones='{}'::jsonb then
     raise exception 'WEAPON_INVALID_REQUEST';
    end if;
    for entry in select * from jsonb_each_text(p_stones) loop
     if entry.key not in ('006','007','008') or jsonb_typeof(p_stones->entry.key)<>'number'
      or entry.value !~ '^[1-9][0-9]{0,2}$' then raise exception 'WEAPON_INVALID_REQUEST';end if;
     amount:=entry.value::integer;
     changes:=changes||jsonb_build_object(entry.key,-amount);
     points:=points+amount*(case entry.key when '006' then 100 when '007' then 500 else 2000 end);
    end loop;
    select least(points,sum(astral_weapon_private.required(l,def.stars))::integer-owned.xp) into coins
     from generate_series(owned.level,49) l;
    if coins<=0 then raise exception 'WEAPON_LEVEL_CAP';end if;
    owned.xp:=owned.xp+coins;
    reason:='WEAPON_EXP';
   elsif p_action='ascend' then
    if owned.stage>=2 or owned.level<>cap then raise exception 'WEAPON_ASCENSION_LOCKED';end if;
    owned.stage:=owned.stage+1;
    cap:=cap+10;
    changes:=jsonb_build_object('005',-(case when def.stars=5 then 10 else 8 end)*owned.stage);
    coins:=(case when def.stars=5 then 30000 else 24000 end)*owned.stage;
    reason:='WEAPON_ASCENSION';
   else
    owned.equipped:=p_action='equip';
   end if;
   if reason is not null then
    perform astral_wallet_private.post_entry(actor,'inmana',-coins,'weapon-growth:'||p_request::text,'spend');
    perform astral_game_private.apply_material_transaction(actor,
     md5('weapon-growth:'||actor::text||':'||p_request::text)::uuid,reason,changes);
    while owned.level<cap loop
     need:=astral_weapon_private.required(owned.level,def.stars);
     exit when owned.xp<need;
     owned.xp:=owned.xp-need;
     owned.level:=owned.level+1;
    end loop;
   end if;
   update astral_weapon_private.inventory as i set level=owned.level,stage=owned.stage,
    xp=owned.xp,equipped=owned.equipped,revision=i.revision+1
    where i.user_id=actor and i.weapon_id=def.weapon_id returning i.* into owned;
  end if;
 end if;
 result:=jsonb_build_object('schemaVersion',1,'user_id',actor,'enabled',true,'eligible',eligible,
  'weapon',case when owned.weapon_id is not null then jsonb_build_object('id',def.weapon_id,'revision',def.revision,
   'stars',def.stars,'level',owned.level,'stage',owned.stage,'xp',owned.xp,'serial',owned.revision,
   'equipped',owned.equipped and active_character) end,
  'inmana',coalesce((select balance_after from astral_online.wallet_entries where user_id=actor and currency='inmana'
   order by entry_id desc limit 1),0)::text,
  'materials',coalesce((select jsonb_object_agg(m.material_id,m.amount) from astral_game_private.material_balance m
   where m.user_id=actor and m.material_id in ('005','006','007','008')),'{}'::jsonb));
 if p_action<>'read' then insert into astral_weapon_private.receipt values(actor,p_request,args,result);end if;
 return result;
end;
$$;
revoke all on function public.astral_weapon_growth(text,uuid,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.astral_weapon_growth(text,uuid,integer,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
