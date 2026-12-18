begin;
create schema if not exists astral_stage_private;
revoke all on schema astral_stage_private from public,anon,authenticated,service_role;
create table if not exists astral_stage_private.issuance(id text primary key, revision int not null, pin text not null, envelope jsonb not null, signature text not null, foreign key(id,revision) references astral_online.character_versions(character_id,revision));
create table if not exists astral_stage_private.invites(email text primary key);
-- Provision approved test member emails out of band. Never commit the allowlist.
create table if not exists astral_stage_private.matches(id uuid primary key, owner_id uuid not null references astral_online.accounts(user_id), data jsonb not null, stamp jsonb not null, expires_at timestamptz not null, command_hash text, receipt jsonb,check ((receipt is null)=(command_hash is null)));
create index if not exists fel_stage_match_owner on astral_stage_private.matches(owner_id,expires_at);
alter table astral_stage_private.issuance enable row level security;
alter table astral_stage_private.invites enable row level security;
alter table astral_stage_private.matches enable row level security;
grant usage on schema astral_stage_private to service_role;
create or replace function astral_stage_private.owned(u uuid, ids text[]) returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(to_jsonb(r) order by r.ord),'[]'::jsonb) from (
select n.ord, p.character_id id,p.level,p.breakthrough,v.revision,v.element,v.battle_config,i.pin
from unnest(ids) with ordinality n(id,ord)
join astral_online.player_characters p on p.character_id=n.id and p.user_id=u
join astral_online.characters c on c.character_id=p.character_id and c.status='published' and c.published_at<=statement_timestamp()
join astral_online.character_versions v on (v.character_id,v.revision)=(c.character_id,c.current_revision)
join astral_stage_private.issuance i on (i.id,i.revision)=(v.character_id,v.revision)
) r $$;
create or replace function astral_stage_private.entry(u uuid, sess uuid, act text, meta jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a astral_online.accounts%rowtype; m astral_stage_private.matches%rowtype; ids text[]; st jsonb; mid uuid;
begin
 if not exists(select 1 from auth.sessions s join auth.users v on v.id=s.user_id join astral_stage_private.invites i on i.email=lower(v.email)
 where s.id=sess and s.user_id=u and v.email_confirmed_at is not null and not coalesce(v.is_anonymous,true) and (s.not_after is null or s.not_after>clock_timestamp()) and (v.banned_until is null or v.banned_until<=clock_timestamp()))
 then raise exception 'STAGE_FORBIDDEN'; end if;
 if act='provision' then
  if coalesce(char_length(meta->>'nickname'),0) not between 1 and 40 then raise exception 'STAGE_INVALID'; end if;
  insert into astral_online.accounts(user_id,nickname,authority) values(u,meta->>'nickname','tester') on conflict(user_id) do nothing;
 end if;
 select * into a from astral_online.accounts where user_id=u for update;
 if not found then raise exception 'ACCOUNT_NOT_PROVISIONED'; end if;
 if a.authority<>'tester' or a.status<>'active' then raise exception 'STAGE_FORBIDDEN'; end if;
 if act in ('provision','account','collection') then
  insert into astral_testing_private.members(user_id) values(u) on conflict do nothing;
  insert into astral_online.player_characters(user_id,character_id,acquired_via)
  select u,i.id,'test_grant' from astral_stage_private.issuance i join astral_online.characters c on c.character_id=i.id and c.status='published'
  on conflict do nothing;
  if act='collection' then return coalesce((select jsonb_agg(to_jsonb(t)) from (select character_id,level,breakthrough from astral_online.player_characters where user_id=u) t),'[]'::jsonb); end if;
  return to_jsonb(a);
 end if;
 if act in ('owned','start') then
  select array(select jsonb_array_elements_text(meta->'ids')) into ids;
  if ids<>array['CHR-900002']::text[] and ids<>array['CHR-900002','CHR-900001']::text[] then raise exception 'STAGE_INVALID'; end if;
  st:=astral_stage_private.owned(u,ids);
  if act='owned' then return st; end if;
  if st is distinct from meta->'stamp' or jsonb_array_length(st)<>cardinality(ids) or meta#>'{data,ids}' is distinct from to_jsonb(ids) then raise exception 'STAGE_STALE'; end if;
  delete from astral_stage_private.matches where owner_id=u and expires_at<clock_timestamp()-interval '1 day';
  if (select count(*) from astral_stage_private.matches where owner_id=u and receipt is null and expires_at>clock_timestamp())>=8 then raise exception 'STAGE_BUSY'; end if;
  insert into astral_stage_private.matches(id,owner_id,data,stamp,expires_at)
   values((meta->>'battleId')::uuid,u,meta->'data',st,clock_timestamp()+interval '15 minutes') returning * into m;
 else
  mid:=(meta->>'battleId')::uuid;
  select * into m from astral_stage_private.matches where id=mid and owner_id=u for update;
  if not found then raise exception 'STAGE_MATCH_MISSING'; end if;
  if act='finish' then
   if m.receipt is not null then
    if m.command_hash is distinct from meta->>'hash' then raise exception 'STAGE_CONFLICT'; end if;
   else
    if m.expires_at<=clock_timestamp() then raise exception 'STAGE_EXPIRED'; end if;
    if m.stamp is distinct from astral_stage_private.owned(u,array(select jsonb_array_elements_text(m.data->'ids'))) then raise exception 'STAGE_STALE'; end if;
    if meta#>>'{receipt,battleId}' is distinct from mid::text or meta#>'{receipt,credited}' is distinct from 'false'::jsonb or meta#>'{receipt,pending}' is distinct from 'false'::jsonb then raise exception 'STAGE_INVALID'; end if;
    update astral_stage_private.matches set command_hash=meta->>'hash',receipt=meta->'receipt' where id=mid returning * into m;
   end if;
  elsif act<>'read' then raise exception 'STAGE_INVALID'; end if;
 end if;
 return to_jsonb(m)-'owner_id';
end $$;
revoke all on all functions in schema astral_stage_private from public,anon,authenticated,service_role;
grant execute on function astral_stage_private.entry(uuid,uuid,text,jsonb) to service_role;
create or replace function public.astral_felicia_stage(u uuid,sess uuid,act text,meta jsonb) returns jsonb language sql security invoker set search_path='' as $$ select astral_stage_private.entry(u,sess,act,meta) $$;
revoke all on function public.astral_felicia_stage(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.astral_felicia_stage(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;