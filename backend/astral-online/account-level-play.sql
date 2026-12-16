begin;
create table astral_aal_private.reward_claims (
  user_id uuid not null references astral_online.accounts(user_id) on delete cascade,
  level integer not null references astral_aal_private.levels(level) check (level > 1),
  primary key (user_id, level)
);

create function public.astral_account_level_play(p_action text, p_step integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  reached integer;
  step integer;
  reward integer;
begin
  -- Serialize these transactions with wallet credits before acquiring progress locks.
  perform 1 from astral_online.accounts where user_id=actor and status='active' for update;
  if not found then raise exception 'ACCOUNT_INACTIVE' using errcode='42501'; end if;

  select count(*) into step from astral_aal_private.grants
    where user_id=actor and source='prologue';
  if p_action='story' then
    if p_step is null or p_step not between 1 and 3 or p_step > step + 1 then
      raise exception 'AAL_STORY_ORDER' using errcode='22023';
    end if;
    if p_step = step + 1 then
      perform public.astral_grant_account_xp(actor, 'prologue', 'chapter-' || p_step, 150);
      step := p_step;
    end if;
  elsif p_action='claim' then
    reached := (public.astral_account_level()->>'level')::integer;
    for reward in
      insert into astral_aal_private.reward_claims(user_id, level)
      select actor, level from astral_aal_private.levels where level between 2 and reached order by level
      on conflict do nothing returning level
    loop
      perform astral_wallet_private.post_entry(actor, 'starstone', 30, 'aal:' || reward || ':starstone', 'award');
      perform astral_wallet_private.post_entry(actor, 'inmana', 5000, 'aal:' || reward || ':inmana', 'award');
    end loop;
  elsif p_action is distinct from 'read' then
    raise exception 'AAL_INVALID_ACTION' using errcode='22023';
  end if;

  return public.astral_account_level() || jsonb_build_object(
    'storyStep', step,
    'rewardClaims', coalesce((select jsonb_agg(level order by level) from astral_aal_private.reward_claims
                              where user_id=actor), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.astral_account_level_play(text,integer) from public, anon, authenticated, service_role;
grant execute on function public.astral_account_level_play(text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
