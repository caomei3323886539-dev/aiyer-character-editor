-- Release candidate: apply only after isolated database tests and existing publisher grants are verified.
-- Preserves permissions; does not create an approval, publish a role, or grant ownership.
create or replace function public.astral_publish_character(p_actor uuid,p_payload jsonb,p_expected_revision integer)
returns integer language plpgsql security invoker set search_path='' as $$
declare
  cid text := p_payload->>'character_id';
  rev integer := (p_payload->>'revision')::integer;
  old_rev integer;
  old_status text;
begin
  if p_expected_revision is null or p_expected_revision<0 or rev is null or rev<>p_expected_revision+1 then raise exception 'INVALID_REVISION'; end if;
  perform 1 from astral_online.accounts where user_id=p_actor and status='active' and authority in ('admin','owner') for share;
  if not found then raise exception 'PUBLISH_FORBIDDEN'; end if;
  if not (p_expected_revision=0 and p_payload=$felicia${"asset_manifest":[{"bytes":2215347,"kind":"portrait","path":"assets/character/official/CHR-900002/r1/portrait.png","sha256":"9180c972208e7878bfeeb55697ae14680fd0948ad21a088872eb66452b19e591"},{"bytes":356173,"kind":"avatar","path":"assets/character/official/CHR-900002/r1/avatar.png","sha256":"a264af852a5507a1570db3abf1fb809768a4457fc0e47a92c9ab55a2b5d62455"},{"bytes":2276951,"kind":"battle-portrait","path":"assets/character/official/CHR-900002/r1/battle-portrait.png","sha256":"6871203b44acd6bd06d599d1c2d19b87f8bb29e3a4ae807e021cc8de5fa93cfa"}],"battle_config":{"candidateSha256":"6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775","engine":"APB-extension/1","engineSha256":"024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09","extension":{"adv":{"critDamage":150,"critRate":10,"elements":{"光":{"elementDamage":15,"elementPen":0,"elementResistance":15,"neutralResistance":0},"冰":{"elementDamage":15,"elementPen":0,"elementResistance":15,"neutralResistance":0},"地":{"elementDamage":15,"elementPen":0,"elementResistance":15,"neutralResistance":0},"暗":{"elementDamage":15,"elementPen":0,"elementResistance":15,"neutralResistance":0},"水":{"elementDamage":15,"elementPen":0,"elementResistance":15,"neutralResistance":0},"火":{"elementDamage":15,"elementPen":0,"elementResistance":15,"neutralResistance":0},"空数":{"elementDamage":15,"elementPen":0,"elementResistance":15,"neutralResistance":0},"草":{"elementDamage":15,"elementPen":0,"elementResistance":15,"neutralResistance":0},"雷":{"elementDamage":15,"elementPen":0,"elementResistance":15,"neutralResistance":0},"风":{"elementDamage":15,"elementPen":0,"elementResistance":15,"neutralResistance":0}},"energyEfficiency":125,"healingBonus":0},"base":{"attack":648,"defense":24,"hp":612,"mp":864,"speed":118},"desc":"神之谷图书馆的建立者。平日随和怕麻烦，唯独对未知的知识有着用不完的好奇。见证天翼族由盛转衰后，她格外珍惜身边的同伴，以魂锁维系彼此的生命。","element":"暗","exploration":{"boardNodes":3,"cooldown":2,"costSoulPct":5,"diameterM":25,"effect":"消耗5%灵魂之力，冷却2回合。直径25米，棋盘适配周围3个节点。感知隐藏、隐身生命和部分遭遇事件，不揭示具体身份与完整属性。","name":"灵魂扫描"},"id":"CHR-900002","inc":{"attack":27,"defense":3,"hp":62,"mp":15,"speed":2},"name":"菲莉娅","race":"天翼族","rev":1,"role":"辅助","skills":[{"buff":0,"cooldown":0,"costPct":0,"effect":"单体暗伤，3段各36%。若攻击前已有3层印记，额外造成40%攻击力的暗伤。攻击结束后施加1层灵魂印记并恢复6%最大魔力。印记持续3回合，重复施加刷新，每层使目标受到菲莉娅的伤害提高4%，最多3层，满层进入灵魂共振。","gain":6,"mode":"damage","name":"空魂之锁·灵魂震荡","percent":108,"rules":{"hitPct":36,"hits":3,"markAfterAttack":1,"resonanceBeforeAttackBonusPct":40,"restoreMaxMpPct":6,"target":"enemy"},"slot":"普通攻击"},{"buff":0,"cooldown":3,"costPct":5,"effect":"对至少有1层印记的单体造成286%暗伤并链接2回合。按1/2/3层转移自身结算后伤害的30%/40%/50%。目标死亡断链，转移伤害不重复触发伤害转移。","gain":0,"mode":"damage","name":"生命链·转","percent":286,"rules":{"capPct":50,"durationTurns":2,"phase":"afterMitigation","recursive":false,"requireMarks":1,"target":"enemy","transferPctByStack":[0,30,40,50]},"slot":"主力技能"},{"buff":0,"cooldown":3,"costPct":10,"effect":"与一名队友链接2回合。双方当前生命总量按各自生命上限占比分配。双方共享50%可共享增益，分担50%可共享减益，受到的治疗提高15%。共享不递归，排除眩晕、冻结、死亡、复活、无敌和特殊机制。","gain":0,"mode":"soulShare","name":"生命链·共享","percent":0,"rules":{"conserveTotalHp":true,"durationTurns":2,"equalize":"sumCurrentHp/sumMaxHp","exclude":["stun","freeze","death","revive","invincible","special"],"healingReceivedPct":15,"negativeSplitPct":50,"positiveCopyPct":50,"recursive":false,"target":"otherLivingAlly"},"slot":"衍生技能"},{"buff":0,"cooldown":0,"costPct":100,"effect":"每场限用1次。魔力至少80%时消耗全部剩余魔力，对全体敌人造成暗伤，含无形目标。每个目标按（864%＋48%×自身印记层数）×施放前魔力比例结算，随后清除其印记。解除全部生命链接并脱力1回合，无法行动，结束时恢复20%最大魔力。","gain":0,"mode":"damage","name":"魂·雷击","percent":864,"rules":{"breakAllLinks":true,"consumeMarksAfterHit":true,"costBasis":"allCurrentMp","diameterM":50,"element":"暗","includeIntangible":true,"minMpPct":80,"perMarkPct":48,"recoverMaxMpPct":20,"scale":"currentMpBeforeCast/maxMp","skipTurns":1,"target":"allEnemies","usesPerBattle":1,"visual":"灵魂雷电"},"slot":"绝招"}],"soulRules":{"equipmentIncluded":false,"initialUnlocked":[],"links":{"breakOnDeath":true,"rangeM":50,"sharedStatusCanRetrigger":false,"transferCanRetrigger":false},"mark":{"damageBonusPctPerStack":4,"durationTurns":3,"maxStacks":3,"name":"灵魂印记","refresh":true,"resonanceAt":3,"sourceOnly":true},"resonance":"灵魂共振","schema":"soul-link-v1","skillLevels":[1,1,1,1],"talentUnlock":"心魂石"},"talents":[{"effect":"普攻总倍率提高至126%（每段42%），每次施加2层印记，每层增伤提高至6%。","name":"无形之楔","rules":{"basicHitPct":42,"damageBonusPctPerStack":6,"marksPerBasic":2},"source":"talent-0","unlocked":false},{"effect":"建立生命链·转时获得最大魔力25%的护盾，持续2回合。链接延长至3回合，链接目标死亡恢复10%最大魔力。转移上限仍为50%。","name":"魂锁的庇护","rules":{"onLinkedEnemyDeathRestorePct":10,"onTransferShieldMaxMpPct":25,"shieldTurns":2,"transferTurns":3},"source":"talent-1","unlocked":false},{"effect":"增益共享比例提高至70%，减益分担仍为50%。共享期间双方受到伤害降低12%，结束时各恢复自身最大生命的10%。","name":"余翼相依","rules":{"damageReductionPct":12,"onEndHealMaxHpPct":10,"positiveCopyPct":70},"source":"talent-2","unlocked":false},{"effect":"绝招基础倍率提高至960%，每层印记追加60%，对共振目标暴击率额外提高15个百分点。脱力结束恢复35%最大魔力。","name":"灭世之日的残响","rules":{"perMarkPct":60,"recoverMaxMpPct":35,"resonanceCritPoints":15,"ultimatePct":960},"source":"talent-3","unlocked":false}]},"progression":{"base":{"attack":648,"defense":24,"hp":612,"mp":864,"speed":118},"breakthroughEvery":10,"increments":{"attack":27,"defense":3,"hp":62,"mp":15,"speed":2},"levelCap":90},"skills":[{"effect":"单体暗伤，3段各36%。若攻击前已有3层印记，额外造成40%攻击力的暗伤。攻击结束后施加1层灵魂印记并恢复6%最大魔力。印记持续3回合，重复施加刷新，每层使目标受到菲莉娅的伤害提高4%，最多3层，满层进入灵魂共振。","name":"空魂之锁·灵魂震荡"},{"effect":"对至少有1层印记的单体造成286%暗伤并链接2回合。按1/2/3层转移自身结算后伤害的30%/40%/50%。目标死亡断链，转移伤害不重复触发伤害转移。","name":"生命链·转"},{"effect":"与一名队友链接2回合。双方当前生命总量按各自生命上限占比分配。双方共享50%可共享增益，分担50%可共享减益，受到的治疗提高15%。共享不递归，排除眩晕、冻结、死亡、复活、无敌和特殊机制。","name":"生命链·共享"},{"effect":"每场限用1次。魔力至少80%时消耗全部剩余魔力，对全体敌人造成暗伤，含无形目标。每个目标按（864%＋48%×自身印记层数）×施放前魔力比例结算，随后清除其印记。解除全部生命链接并脱力1回合，无法行动，结束时恢复20%最大魔力。","name":"魂·雷击"}],"talentDisplay":[{"effect":"普攻总倍率提高至126%（每段42%），每次施加2层印记，每层增伤提高至6%。","name":"无形之楔"},{"effect":"建立生命链·转时获得最大魔力25%的护盾，持续2回合。链接延长至3回合，链接目标死亡恢复10%最大魔力。转移上限仍为50%。","name":"魂锁的庇护"},{"effect":"增益共享比例提高至70%，减益分担仍为50%。共享期间双方受到伤害降低12%，结束时各恢复自身最大生命的10%。","name":"余翼相依"},{"effect":"绝招基础倍率提高至960%，每层印记追加60%，对共振目标暴击率额外提高15个百分点。脱力结束恢复35%最大魔力。","name":"灭世之日的残响"}]},"character_id":"CHR-900002","display_name":"菲莉娅","element":"暗","profile":{"description":"神之谷图书馆的建立者。平日随和怕麻烦，唯独对未知的知识有着用不完的好奇。见证天翼族由盛转衰后，她格外珍惜身边的同伴，以魂锁维系彼此的生命。","race":"天翼族","rarity":5,"region":"神之谷"},"revision":1,"role":"辅助","schema_version":1}$felicia$::jsonb) and (cid is null or cid !~ '^CHR-[0-9]{6}$' or (p_payload->>'schema_version') is distinct from '1'
    or jsonb_typeof(p_payload->'profile') is distinct from 'object'
    or jsonb_typeof(p_payload->'battle_config') is distinct from 'object'
    or jsonb_typeof(p_payload->'asset_manifest') is distinct from 'array'
    or (p_payload->'battle_config'->>'engine') is distinct from 'APB-1.0-RC1-growth-v4'
    or jsonb_typeof(p_payload->'battle_config'->'growth') is distinct from 'object'
    or (p_payload->'battle_config'->'growth'->>'policy') is distinct from 'actual-core-3.5.4-cap-only-v1'
    or jsonb_typeof(p_payload->'battle_config'->'growth'->'levels') is distinct from 'array'
    or jsonb_array_length(p_payload->'battle_config'->'growth'->'levels')<>90
    or jsonb_typeof(p_payload->'battle_config'->'dynamic') is distinct from 'object'
    or jsonb_typeof(p_payload->'battle_config'->'dynamic'->'talents') is distinct from 'array'
    or coalesce(jsonb_typeof(p_payload->'battle_config'->'dynamic'->'weapon'),'missing') not in ('null','object')
    or jsonb_typeof(p_payload->'battle_config'->'advanced') is distinct from 'object'
    or not ((p_payload->'battle_config'->'advanced') ?& array['critRate','critDamage','energyEfficiency','healingBonus','elements'])
    or jsonb_typeof(p_payload->'battle_config'->'advanced'->'elements') is distinct from 'object'
    or not ((p_payload->'battle_config'->'advanced'->'elements') ?& array['火','水','风','雷','冰','草','地','光','暗','空数'])
    or jsonb_typeof(p_payload->'battle_config'->'skills') is distinct from 'array'
    or jsonb_array_length(p_payload->'battle_config'->'skills')<>4
    or jsonb_array_length(p_payload->'asset_manifest')<>3) then raise exception 'INVALID_PAYLOAD'; end if;
  insert into astral_online.characters(character_id) values(cid) on conflict(character_id) do nothing;
  select current_revision,status into old_rev,old_status from astral_online.characters where character_id=cid for update;
  if coalesce(old_rev,0)<>p_expected_revision or old_status='retired' then raise exception 'STALE_OR_RETIRED'; end if;
  insert into astral_online.character_versions(character_id,revision,schema_version,display_name,element,role,profile,battle_config,asset_manifest)
   values(cid,rev,1,p_payload->>'display_name',p_payload->>'element',p_payload->>'role',p_payload->'profile',p_payload->'battle_config',p_payload->'asset_manifest');
  update astral_online.characters set current_revision=rev,status='published',published_at=now() where character_id=cid;
  insert into astral_online.release_history(character_id,revision,action) values(cid,rev,'publish');
  return rev;
end $$;
-- Review candidate, not a standalone release or role grant.
CREATE OR REPLACE FUNCTION public.astral_world_catalog()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(to_jsonb(result) order by result.character_id),'[]'::jsonb)
 from (
  select v.character_id,v.revision,v.schema_version,v.display_name,v.element,v.role,
   (jsonb_build_object('race',v.profile->>'race','description',v.profile->>'description') ||
    case when v.character_id='CHR-900002' and v.revision=1 and v.battle_config->>'engine'='APB-extension/1' and v.battle_config->>'candidateSha256'='6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775' and v.battle_config->>'engineSha256'='024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09' then jsonb_build_object('region',v.profile->>'region','rarity',5) else '{}'::jsonb end) as profile,
   jsonb_build_object('skills',coalesce((
    select jsonb_agg((jsonb_build_object('name',s.value->>'name') ||
      case when v.character_id='CHR-900002' and v.revision=1 and v.battle_config->>'engine'='APB-extension/1' and v.battle_config->>'candidateSha256'='6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775' and v.battle_config->>'engineSha256'='024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09' then jsonb_build_object('effect',s.value->>'effect') else '{}'::jsonb end) order by s.slot)
    from jsonb_array_elements(case when jsonb_typeof(v.battle_config->'skills')='array'
      then v.battle_config->'skills' else '[]'::jsonb end) with ordinality as s(value,slot)
    where s.slot<=4),'[]'::jsonb)) ||
   case when v.character_id='CHR-900002' and v.revision=1 and v.battle_config->>'engine'='APB-extension/1' and v.battle_config->>'candidateSha256'='6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775' and v.battle_config->>'engineSha256'='024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09' then jsonb_build_object(
    'engine','APB-extension/1','candidateSha256','6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775','engineSha256','024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09',
    'progression',jsonb_build_object('levelCap',90,'breakthroughEvery',10,
     'base','{"hp":612,"mp":864,"attack":648,"defense":24,"speed":118}'::jsonb,
     'increments','{"hp":62,"mp":15,"attack":27,"defense":3,"speed":2}'::jsonb),
    'talentDisplay',coalesce((select jsonb_agg(jsonb_build_object('name',t.x->>'name','effect',t.x->>'effect') order by t.ord)
      from jsonb_array_elements(case when jsonb_typeof(v.battle_config->'talentDisplay')='array' then v.battle_config->'talentDisplay' else '[]'::jsonb end) with ordinality t(x,ord)
      where t.ord<=4),'[]'::jsonb)
   ) else '{}'::jsonb end as battle_config,
   coalesce((
    select jsonb_agg(jsonb_build_object('kind',a.value->>'kind','path',a.value->>'path',
      'sha256',a.value->>'sha256','bytes',a.value->'bytes') order by a.value->>'kind')
    from jsonb_array_elements(v.asset_manifest) as a(value)
    where a.value->>'kind' in ('avatar','portrait','battle-portrait')
      and a.value->>'path' = 'assets/character/official/'||v.character_id||'/r'||v.revision::text||'/'||(a.value->>'kind')||'.png'
   ),'[]'::jsonb) as asset_manifest
  from astral_online.characters as c
  join astral_online.character_versions as v on (v.character_id,v.revision)=(c.character_id,c.current_revision)
  where c.status='published' and c.published_at<=now()
  order by v.character_id
  limit 1000
 ) as result
$function$
;
