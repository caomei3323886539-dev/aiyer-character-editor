-- Deploy after the account foundation. No player balances or progress are seeded.
begin;
create schema astral_bond_private;
revoke all on schema astral_bond_private from public,anon,authenticated,service_role;
create table astral_bond_private.levels (
 level integer primary key, xp integer not null unique, hp integer not null, attack integer not null
);
insert into astral_bond_private.levels values
 (1,0,0,0),
 (2,100,120,36),
 (3,210,240,72),
 (4,330,360,108),
 (5,460,480,144),
 (6,600,600,180),
 (7,750,720,216),
 (8,910,840,252),
 (9,1080,960,288),
 (10,1260,1080,324),
 (11,1460,1200,360),
 (12,1680,1320,396),
 (13,1920,1440,432),
 (14,2180,1560,468),
 (15,2460,1680,504),
 (16,2760,1800,540),
 (17,3080,1920,576),
 (18,3420,2040,612),
 (19,3780,2160,648),
 (20,4160,2280,684),
 (21,4460,2400,720),
 (22,4780,2520,756),
 (23,5120,2640,792),
 (24,5480,2760,828),
 (25,5860,2880,864),
 (26,6260,3000,900),
 (27,6680,3120,936),
 (28,7120,3240,972),
 (29,7580,3360,1008),
 (30,8060,3480,1044),
 (31,8580,3600,1080),
 (32,9120,3720,1116),
 (33,9680,3840,1152),
 (34,10260,3960,1188),
 (35,10860,4080,1224),
 (36,11480,4200,1260),
 (37,12120,4320,1296),
 (38,12780,4440,1332),
 (39,13460,4560,1368),
 (40,14160,4680,1404),
 (41,14900,4800,1440),
 (42,15680,4920,1476),
 (43,16500,5040,1512),
 (44,17360,5160,1548),
 (45,18260,5280,1584),
 (46,19200,5400,1620),
 (47,20180,5520,1656),
 (48,21200,5640,1692),
 (49,22260,5760,1728),
 (50,23360,5880,1764);
create table astral_bond_private.progress (
 user_id uuid not null, character_id text not null,
 xp integer not null default 0 check(xp between 0 and 23360),
 last_talk date,
 primary key(user_id,character_id),
 foreign key(user_id,character_id) references astral_online.player_characters on delete cascade
);
create table astral_bond_private.claims (
 user_id uuid not null, character_id text not null, level integer not null check(level in (15,25,50)),
 claimed_at timestamptz not null default now(),
 primary key(user_id,character_id,level),
 foreign key(user_id,character_id) references astral_online.player_characters on delete cascade
);
create function public.astral_bond(p_character text,p_action text default 'read',p_level integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 day_utc date:=(statement_timestamp() at time zone 'UTC')::date;
 current_xp integer:=0;
 talked date;
 rank astral_bond_private.levels%rowtype;
begin
 if actor is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
 perform 1 from astral_online.accounts where user_id=actor and status='active' for share;
 if not found then raise exception 'ACCOUNT_INACTIVE' using errcode='42501'; end if;
 perform 1 from astral_online.player_characters p join astral_online.characters c using(character_id)
 where p.user_id=actor and p.character_id=p_character and c.status='published'
 for update of p;
 if not found then raise exception 'BOND_NOT_OWNED' using errcode='42501'; end if;
 if p_action='talk' then
  insert into astral_bond_private.progress values(actor,p_character,50,day_utc)
  on conflict(user_id,character_id) do update
   set xp=least(23360,progress.xp+50),last_talk=day_utc
   where progress.last_talk is distinct from day_utc and progress.xp<23360;
 elsif p_action is distinct from 'read' and p_action is distinct from 'claim' then
  raise exception 'BOND_INVALID_ACTION' using errcode='22023';
 end if;
 select xp,last_talk into current_xp,talked from astral_bond_private.progress
 where user_id=actor and character_id=p_character;
 current_xp:=coalesce(current_xp,0);
 select * into rank from astral_bond_private.levels where xp<=current_xp order by level desc limit 1;
 if p_action='claim' then
  if p_level is null or p_level not in (15,25,50) or p_level>rank.level then
   raise exception 'BOND_REWARD_UNAVAILABLE' using errcode='22023';
  end if;
  insert into astral_bond_private.claims(user_id,character_id,level)
   values(actor,p_character,p_level) on conflict do nothing;
 end if;
 return jsonb_build_object('schemaVersion',1,'user_id',actor,'character_id',p_character,
  'xp',current_xp,'level',rank.level,'hp',rank.hp,'attack',rank.attack,
  'talkedToday',talked is not distinct from day_utc,
  'claimed',coalesce((select jsonb_agg(level order by level) from astral_bond_private.claims
    where user_id=actor and character_id=p_character),'[]'::jsonb));
end;
$$;
revoke all on function public.astral_bond(text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.astral_bond(text,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
