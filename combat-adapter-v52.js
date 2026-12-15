/* V5.2: non-mutating adapter for existing Star Archive profiles. */
(function(root){
'use strict';
const engine=typeof module==='object'&&module.exports?require('./combat-cycle-v5.js'):root.aiyerCombatCycleV5;
const plain=v=>String(v??'').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').trim();
const number=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
function costOf(v,cap){
 const t=plain(v);if(/^(无|免费|零消耗|无消耗)$/.test(t))return 0;
 const p=t.match(/^(?:消耗\s*)?(?:最大魔力(?:值|上限)?\s*(?:的)?\s*)?(\d+(?:\.\d+)?)\s*%\s*(?:最大魔力(?:值|上限)?)?$/);
 if(p&&/最大魔力/.test(t)&&cap!==null)return Math.ceil(cap*Number(p[1])/100);
 const m=t.match(/^(\d+(?:\.\d+)?)\s*(?:点)?\s*(?:魔力(?:值)?|MP)?$/i);return m?Number(m[1]):null;
}
function cooldownOf(v){const t=plain(v);if(/^(无|无冷却)$/.test(t))return 1;const m=t.match(/^(\d+)\s*(?:回合)?$/);return m?Number(m[1])+1:null}

/* Conservative extraction: only complete, unconditional, single-effect clauses. */
function inferSkill(s={},stats={}){
 const fields={},evidence={},issues=[];
 const raw=String(s.effect||s.description||'').replace(/<br\s*\/?>|<\/p>|<\/div>/gi,'；');
 const clauses=plain(raw).normalize('NFKC').split(/[。；;\n]+/).map(x=>x.trim()).filter(Boolean);
 const patterns=[
 ['damage',/^(?:对(?:单个)?敌人)?造成\s*(\d+(?:\.\d+)?)\s*(?:点)?(?:物理|魔法|元素)?伤害$/],
 ['heal',/^(?:为自身)?恢复\s*(\d+(?:\.\d+)?)\s*(?:点)?生命(?:值)?$/],
 ['shield',/^(?:获得|生成)\s*(\d+(?:\.\d+)?)\s*(?:点)?护盾$/],
 ['manaGain',/^(?:自身)?恢复\s*(\d+(?:\.\d+)?)\s*(?:点)?魔力(?:值)?$/],
 ['hpCost',/^(?:自身)?消耗\s*(\d+(?:\.\d+)?)\s*(?:点)?生命(?:值)?$/]
 ];
 const seen=new Set();
 for(const clause of clauses){
  let matched=false;
  for(const [k,re] of patterns){const m=clause.match(re);if(!m)continue;matched=true;if(seen.has(k)){delete fields[k];delete evidence[k];issues.push('重复效果：'+k)}else{fields[k]=Number(m[1]);evidence[k]=clause;seen.add(k)}break}
  if(matched)continue;
  const m=clause.match(/^(?:对(?:单个)?敌人)?造成\s*(?:自身)?攻击力(?:的)?\s*(\d+(?:\.\d+)?)\s*%\s*(?:的)?(?:物理|魔法|元素)?伤害$/);
  if(m&&!seen.has('damage')&&number(stats.attack)!==null){fields.damage=number(stats.attack)*Number(m[1])/100;evidence.damage=clause+'（按当前攻击力估算）';seen.add('damage');continue}
  if(m&&seen.has('damage')){delete fields.damage;delete evidence.damage;seen.add('damage')}
  issues.push('未解析：'+clause);
 }
 const complete=clauses.length>0&&issues.length===0;
 if(complete){for(const k of ['damage','heal','shield','manaGain','hpCost','supportTurns'])if(fields[k]===undefined)fields[k]=0;fields.minRound=1;fields.conditionsConfirmed=true;}
 return {fields,evidence,issues,complete};
}


/* V5.6: explicit attribute expressions, never executable text. */
function inferFormula(s={}){
 const clauses=plain(String(s.effect||s.description||'').replace(/<br\s*\/?>|<\/p>|<\/div>/gi,'；')).normalize('NFKC').split(/[。；;\n]+/).map(x=>x.trim()).filter(Boolean);
 const attrs={'攻击力':'attack','防御力':'defense','最大生命值':'hp','最大生命':'hp','最大魔力值':'mp','最大魔力':'mp','速度':'speed'};
 const rules=[['damage',/^(?:对(?:单个)?敌人)?造成\s*(?:自身)?(攻击力|防御力|最大生命值?|最大魔力值?|速度)(?:的)?\s*(\d+(?:\.\d+)?)\s*%\s*(?:的)?(?:物理|魔法|元素)?伤害$/],['heal',/^(?:为自身)?恢复\s*(?:自身)?(攻击力|防御力|最大生命值?|最大魔力值?|速度)(?:的)?\s*(\d+(?:\.\d+)?)\s*%\s*(?:的)?生命(?:值)?$/],['shield',/^(?:获得|生成)\s*(?:自身)?(攻击力|防御力|最大生命值?|最大魔力值?|速度)(?:的)?\s*(\d+(?:\.\d+)?)\s*%\s*(?:的)?护盾$/],['manaGain',/^(?:自身)?恢复\s*(?:自身)?(最大魔力值?)(?:的)?\s*(\d+(?:\.\d+)?)\s*%\s*(?:的)?魔力(?:值)?$/],['hpCost',/^(?:自身)?消耗\s*(?:自身)?(最大生命值?)(?:的)?\s*(\d+(?:\.\d+)?)\s*%\s*(?:的)?生命(?:值)?$/]];
 const result={},seen=new Set();
 for(const clause of clauses)for(const [k,re] of rules){const m=clause.match(re);if(!m)continue;if(seen.has(k))delete result[k];else result[k]={stat:attrs[m[1]],percent:Number(m[2]),source:clause};seen.add(k);break}
 // Reject competing clauses of the same effect, including conditional text.
 for(const k of Object.keys(result)){const re={damage:/伤害/,heal:/恢复.*生命/,shield:/护盾/,manaGain:/恢复.*魔力/,hpCost:/消耗.*生命/}[k];if(clauses.filter(t=>re.test(t)).length!==1)delete result[k]}
 return result;
}
function formulaValue(formula,stats){if(!formula||!['hp','mp','attack','defense','speed'].includes(formula.stat))return null;const n=number(stats[formula.stat]),p=number(formula.percent);return n===null||p===null||!Number.isFinite(n*p/100)?null:n*p/100}
function resolveStats(c,config){const old=c.combat?.numericDesign?.stats||{};return Object.fromEntries(['hp','mp','attack','defense','speed'].map(k=>[k,number(config.attributeValues?.[k]??(k==='mp'?config.manaMax:k==='hp'?config.hpMax:undefined)??old[k]?.base)]))}

function weaponLink(c={},config={}){
 const w=(globalThis.AstralLoadout?globalThis.AstralLoadout.current(c.equipment):c.equipment?.exclusive)||{},p=c.characterType==='companion'?c.companionProfile472||{}:c;
 const norm=v=>plain(v).replace(/元素$/,'').replace(/^木$/,'草');
 const element=norm(w.element),holder=norm(p.element||p.attribute||c.element),enabled=w.equipped!==false&&config.weaponEnabled!==false&&!!(plain(w.name)||element)&&number(w.attack)!==null;
 const attack=enabled?number(w.attack):0,bonus=enabled&&element?number(w.elementDamage)||0:0;
 const resonance=enabled&&!!element&&element===holder&&!!plain(w.resonanceEffect);
 const inherent=enabled?plain(w.inherentEffect):'',resonanceText=resonance?plain(w.resonanceEffect):'';
 const m=inherent.match(/^使用此武器造成(.+?)属性伤害时，伤害提高(\d+(?:\.\d+)?)%。$/);
 const supported=m&&m[1]===element?Number(m[2]):0;
 const pending=[],rules=[];
 const parse=(text,kind)=>{const t=text.replace(/^持有者元素为[^。]+时激活。/,'');let m;
 if(t==='释放主力技能后，若该技能剩余冷却至少2回合，使其剩余冷却减少1回合。每3回合最多触发一次。')return {kind,event:'main',effect:'cooldown',value:1,interval:3};
 if((m=t.match(/^累计消耗达到自身最大魔力的30%时，恢复最大魔力的(\d+(?:\.\d+)?)%。每3回合最多触发一次。$/)))return {kind,event:'spent',effect:'mana',value:Number(m[1])/100,interval:3};
 if((m=t.match(/^释放绝招造成的首次直接伤害提高(\d+(?:\.\d+)?)%。每3回合最多触发一次。$/)))return {kind,event:'ultimate',effect:'damage',value:Number(m[1])/100,interval:3};
 if((m=t.match(/^释放治疗技能时，治疗量提高(\d+(?:\.\d+)?)%。每2回合最多触发一次。$/)))return {kind,event:'heal',effect:'heal',value:Number(m[1])/100,interval:2};
 if((m=t.match(/^释放主力技能后恢复最大魔力的(\d+(?:\.\d+)?)%。每3回合最多触发一次。$/)))return {kind,event:'main',effect:'mana',value:Number(m[1])/100,interval:3};
 if((m=t.match(/^释放绝招后，下一次主力技能伤害提高(\d+(?:\.\d+)?)%，持续2回合。每3回合最多触发一次。$/)))return {kind,event:'ultimate',effect:'nextMain',value:Number(m[1])/100,interval:3};
 if((m=t.match(/^释放治疗技能后，下一次治疗量提高(\d+(?:\.\d+)?)%，持续2回合。每3回合最多触发一次。$/)))return {kind,event:'heal',effect:'nextHeal',value:Number(m[1])/100,interval:3};
 if((m=t.match(/^对生命(高于70|低于40)%的目标造成直接伤害时，该次伤害提高(\d+(?:\.\d+)?)%。每2回合最多触发一次。$/)))return {kind,event:m[1]==='高于70'?'enemyHigh':'enemyLow',effect:'damage',value:Number(m[2])/100,interval:2};
 return null};
 for(const [kind,t] of [['固有能力',inherent],['共鸣效果',resonanceText]]){if(!t||(kind==='固有能力'&&m))continue;const r=parse(t,kind);if(r){if(['enemyHigh','enemyLow'].includes(r.event)&&!Array.isArray(config.enemyHpPercentByTurn))pending.push(kind+'：需提供敌方生命比例场景');else rules.push(r)}else pending.push(kind+'：当前单人循环不支持该条件');}
 return {enabled,attack,element,holder,bonus,resonance,inherentBonus:supported,pending,rules};
}
function adapt(c={},config={}){
 const missing=[],skills=[],talents=[];
 const stats=resolveStats(c,config),weapon=weaponLink(c,config);if(stats.attack!==null)stats.attack+=weapon.attack;const cap=stats.mp;
 const regen=number(config.manaRegen);
 if(cap===null)missing.push('魔力上限');if(regen===null)missing.push('每回合魔力恢复');
 const raw=Array.isArray(c.skills)?c.skills.slice(0,4):[];
 raw.forEach((s,i)=>{
  if(!plain(s.name)&&!plain(s.effect)&&!plain(s.description))return;
  const id=String(i),x=config.skills?.[id]||{},label=plain(s.name)||'技能'+(i+1);
  const cost=x.cost!==undefined?number(x.cost):costOf(s.cost,cap);
  const cooldown=x.interval!==undefined?number(x.interval):cooldownOf(s.cooldown);
  const inferred=inferFormula(s);const value=k=>x[k]!==undefined?number(x[k]):x.formulaFields?.includes(k)?formulaValue(inferred[k],stats):null;
  const damage=value('damage'),heal=value('heal'),shield=value('shield');
  const fields={priority:number(x.priority),manaGain:value('manaGain'),hpCost:value('hpCost'),supportTurns:number(x.supportTurns),minRound:number(x.minRound)};
  if(cost===null)missing.push(label+'：魔力消耗');
  if(cooldown===null||cooldown<1||!Number.isInteger(cooldown))missing.push(label+'：冷却间隔');
  if(damage===null||heal===null||shield===null)missing.push(label+'：伤害、治疗、护盾（无效果填0）');
  for(const [k,v] of Object.entries(fields))if(v===null)missing.push(label+'：'+k);
  if(x.conditionsConfirmed!==true)missing.push(label+'：触发条件及持续机制未确认');
  const skillElement=plain(x.element||s.element||s.attribute).replace(/元素$/,'').replace(/^木$/,'草');const multiplier=weapon.enabled&&skillElement&&skillElement===weapon.element?1+(weapon.bonus+weapon.inherentBonus)/100:1;skills.push({id,name:label,weaponRole: x.weaponRole||s.weaponRole||(['普通攻击','主力技能','衍生技能','绝招'].includes(s.type)?s.type:''),cost,cooldown,damage:damage===null?null:damage*multiplier,heal,shield,...fields});
 });
 if(!skills.length)missing.push('至少一个有效技能');
 const rawTalents=Array.isArray(c.combat?.talents)?c.combat.talents:[];
 rawTalents.forEach((t,i)=>{if(t.active!==true)return;const x=config.talents?.[String(i)];if(!x||x.confirmed!==true){missing.push((plain(t.name)||'天赋'+(i+1))+'：生效机制未确认');return;}talents.push({...x,active:true})});
 if(plain(c.talentEffect)||plain(c.talentFree)||plain(c.talent)){if(config.profileTalentConfirmed!==true)missing.push('人物固有天赋：生效机制未确认');else if(config.profileTalent)talents.push({...config.profileTalent,active:true});}
 if(config.raceTalentConfirmed!==true)missing.push('种族天赋机制未确认');else if(config.raceTalent)talents.push({...config.raceTalent,active:true});
 return {weapon,complete:missing.length===0,missing,input:{manaMax:cap,manaRegen:regen,hpMax:stats.hp,skills,talents,weaponRules:weapon.rules,enemyHpPercentByTurn:config.enemyHpPercentByTurn},race:c.race||''};
}
function evaluateProfile(c,config){const a=adapt(c,config);const baseline=adapt(c,{...config,weaponEnabled:false});return {...a,evaluation:a.complete?engine.evaluate(a.input):null,weaponBaseline:baseline.complete?engine.evaluate(baseline.input):null}}
function weightFactors(evaluation){const f=evaluation?.factors||{};return {hp:f.hp??1,mp:f.mp??1,attack:f.atk??1,defense:f.def??1,speed:f.speed??1}}
const api={adapt,evaluateProfile,costOf,cooldownOf,weightFactors,inferSkill,inferFormula,formulaValue,resolveStats,weaponLink};if(typeof module==='object'&&module.exports)module.exports=api;else root.aiyerCombatAdapterV52=api;
})(typeof globalThis!=='undefined'?globalThis:this);
