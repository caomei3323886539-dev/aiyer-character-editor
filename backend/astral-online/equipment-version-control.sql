-- AEL v0.8 isolated version-control candidate; not a production migration.
begin;
do $$ begin if current_database()<>'astral_test' then raise exception 'ISOLATED_DATABASE_ONLY';end if;end $$;
create table astral_release_private.equipment_revocations(
 equipment_id text not null,revision integer not null,actor uuid not null references astral_online.accounts(user_id),reason text not null check(char_length(trim(reason)) between 1 and 500),revoked_at timestamptz not null default clock_timestamp(),primary key(equipment_id,revision),foreign key(equipment_id,revision) references astral_release_private.equipment_versions(equipment_id,revision)
);
alter table astral_release_private.equipment_revocations enable row level security;
revoke all on astral_release_private.equipment_revocations from public,anon,authenticated,service_role,astral_publisher_worker;
-- Emergency withdrawal can occur while publishing is locked. It never deletes immutable history.
create function astral_release_private.withdraw_equipment(p_actor uuid,p_id text,p_revision integer,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_reason is null or char_length(trim(p_reason)) not between 1 and 500 then raise exception 'INVALID_REASON';end if;
 perform 1 from astral_online.accounts where user_id=p_actor and status='active' and authority='owner' for share;
 if not found then raise exception 'WITHDRAW_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended('ael:'||p_id,0));
 perform 1 from astral_release_private.equipment_versions where equipment_id=p_id and revision=p_revision;
 if not found then raise exception 'VERSION_NOT_FOUND';end if;
 insert into astral_release_private.equipment_revocations(equipment_id,revision,actor,reason) values(p_id,p_revision,p_actor,trim(p_reason));
end $$;
-- Owner-controlled read projection, not a public endpoint. A withdrawn latest revision is omitted;
-- never silently point current_revision at an older version.
create view astral_release_private.equipment_feed_candidates with (security_invoker=true) as
select v.equipment_id,v.revision,v.package_bytes,v.package_hash,v.approval_id
from astral_release_private.equipment_catalog c join astral_release_private.equipment_versions v on v.equipment_id=c.equipment_id and v.revision=c.current_revision
where not exists(select 1 from astral_release_private.equipment_revocations r where r.equipment_id=v.equipment_id and r.revision=v.revision);
revoke all on astral_release_private.equipment_feed_candidates from public,anon,authenticated,service_role,astral_publisher_worker;
revoke all on function astral_release_private.withdraw_equipment(uuid,text,integer,text) from public,anon,authenticated,service_role,astral_publisher_worker;
commit;
