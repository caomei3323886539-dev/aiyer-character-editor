-- 10 of material 020 per construct or reforge. No player grant or other policy.
-- Port the existing AstralEquipmentGenerator pool, weighting and quality.
set local lock_timeout='4s';
alter table astral_dimensions_private.affix_rule
 add column family text check(family in ('base','advanced','element','skill')),
 add column maximum numeric(10,2) check(maximum>0), add column effect_key text,
 add column element text not null default '';
with definitions(effect_key,label,unit,maximum,family,element) as (
 values ('attack','攻击','',120,'base',''),('critRate','暴击率','%',7.5,'advanced',''),
 ('critDamage','暴击伤害','%',24,'advanced',''),('defense','防御','',85,'base',''),
 ('hp','生命','',360,'base',''),('healingBonus','治疗加成','%',15,'advanced',''),
 ('speed','速度','',18,'base',''),('mp','魔力','',240,'base',''),
 ('energyEfficiency','魔力获取效率','%',15,'advanced',''),
 ('skillLevel0','普攻等级','级',1,'skill',''),('skillLevel1','主力等级','级',1,'skill',''),
 ('skillLevel2','衍生等级','级',1,'skill',''),('skillLevel3','绝招等级','级',1,'skill','')
 union all
 select v.effect_key,e.elem||v.label,v.unit,v.maximum,'element',e.elem
 from (values ('elementDamage','伤害','%',12),('elementResistance','抗性','%',12),
  ('elementPen','穿透','',110),('neutralResistance','无视抗性','%',12)) v(effect_key,label,unit,maximum)
 cross join unnest(array['火','水','风','雷','冰','草','地','光','暗','空数']) e(elem)
)
insert into astral_dimensions_private.affix_rule(slot,key,label,unit,low,high,family,maximum,effect_key,element)
 select s,d.effect_key||case when d.element='' then '' else '_'||array_position(array['火','水','风','雷','冰','草','地','光','暗','空数'],d.element) end,
 d.label,d.unit,1,ceil(d.maximum),d.family,d.maximum,d.effect_key,d.element
 from generate_series(1,3) s cross join definitions d;
alter table astral_dimensions_private.affix_rule
 alter column family set not null, alter column maximum set not null, alter column effect_key set not null;

create or replace function astral_dimensions_private.magic_affixes(p_slot smallint,p_affixes jsonb,p_locks smallint[])
 returns jsonb language plpgsql set search_path='' as $$
declare
 out_rows jsonb:='[]'; held_keys text[];
 idx smallint; rule record; chosen_role text; favored text[]; band_roll double precision;
 quality integer; factor numeric; amount numeric;
begin
 -- Current official growth authority serves only CHR-900001.
 select v.role into chosen_role from astral_online.characters c
 join astral_online.character_versions v on v.character_id=c.character_id and v.revision=c.current_revision
 where c.character_id='CHR-900001' and c.status='published';
 favored:=case chosen_role
  when '输出' then array['attack','critRate','critDamage','elementDamage','elementPen','neutralResistance']
  when '坦克' then array['hp','defense','elementResistance']
  when '治疗' then array['healingBonus','mp','energyEfficiency']
  when '辅助' then array['speed','mp','energyEfficiency']
  when '召唤' then array['mp','energyEfficiency','attack'] else '{}'::text[] end;
 select coalesce(array_agg(p_affixes->n->>'key'),'{}') into held_keys from unnest(p_locks) n;
 for idx in 0..2 loop
  if idx=any(p_locks) then
   out_rows:=out_rows || jsonb_build_array(p_affixes->idx);
  else
   -- Exponential races are equivalent to the original weighted choice.
   with remaining as (
    select r.*,case when effect_key=any(favored) then 3 else 1 end as bias
    from astral_dimensions_private.affix_rule r
    where r.slot=p_slot and not(r.key=any(held_keys))
   ), weighted as (
    select *, (case when family='skill' then 10.0 else 30.0 end)*bias/(sum(bias) over(partition by family)) as weight
    from remaining
   )
   select * into rule from weighted order by -ln(greatest(random(),1e-15))/weight limit 1;
   if not found then raise exception 'DIM_RULE_NOT_OPEN';end if;
   held_keys:=array_append(held_keys,rule.key);
   band_roll:=random();
   quality:=case when band_roll<.15 then 0 when band_roll<.40 then 1 when band_roll<.70 then 2 when band_roll<.90 then 3 else 4 end;
   factor:=(array[.40,.55,.70,.85,1.00])[quality+1];
   amount:=case when rule.unit='级' then 1 when rule.unit='%' then round(rule.maximum*factor,1)
    else greatest(1,round(rule.maximum*factor)) end;
   out_rows:=out_rows || jsonb_build_array(jsonb_build_object('key',rule.key,'label',rule.label,
    'effectKey',rule.effect_key,'element',rule.element,'unit',rule.unit,'value',amount,'quality',quality));
  end if;
 end loop;
 return out_rows;
end $$;

insert into astral_dimensions_private.magic_price(slot,construct,reforge)
 values (1,10,10),(2,10,10),(3,10,10);
-- v1 (287) expected integer affixes. Do not serve fractional gear or allow that
-- client to spend, so it can still fall back to its normal skill/talent snapshot.
create or replace function public.astral_character_dimensions(
 p_character text,p_action text default 'read',p_request uuid default null,p_slot smallint default null,
 p_index smallint default null,p_expected integer default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare snapshot jsonb;
begin
 if p_action in ('construct','reforge','equip','lock') then raise exception 'DIM_RULE_NOT_OPEN';end if;
 snapshot:=astral_dimensions_private.account_dimensions(p_character,p_action,p_request,p_slot,p_index,p_expected);
 if snapshot->'gear'<>'{}'::jsonb then raise exception 'DIM_RULE_NOT_OPEN';end if;
 return jsonb_set(snapshot,'{magicPrices}','{}'::jsonb,false);
end $$;
create function public.astral_character_dimensions_v2(
 p_character text,p_action text default 'read',p_request uuid default null,p_slot smallint default null,
 p_index smallint default null,p_expected integer default null
) returns jsonb language sql security invoker set search_path='' as $$
 select astral_dimensions_private.account_dimensions(p_character,p_action,p_request,p_slot,p_index,p_expected);
$$;
revoke all on function public.astral_character_dimensions_v2(text,text,uuid,smallint,smallint,integer)
 from public,anon,authenticated,service_role;
grant execute on function public.astral_character_dimensions_v2(text,text,uuid,smallint,smallint,integer) to authenticated;
notify pgrst,'reload schema';
