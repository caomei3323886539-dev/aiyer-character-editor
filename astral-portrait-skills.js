/* APB 0.3: read-only skill projection. No executable description text. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./combat-adapter-v52.js'):root.aiyerCombatAdapterV52,typeof module==='object'&&module.exports?require('./astral-portrait-synergy.js'):root.AstralPortraitSynergy);if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralPortraitSkills=api})(globalThis,function(V,Y){
'use strict';
const slots=['普通攻击','主力技能','衍生技能','绝招'],fields=['damage','heal','shield','manaGain','hpCost'];
const number=(v,max=1e12)=>{if(!['number','string'].includes(typeof v)||String(v).trim()==='')return null;const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=max?n:null};
const plain=v=>String(v??'').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').normalize('NFKC').trim();
function amount(v,cap){const t=plain(v);if(/^(无|免费|零消耗|无消耗)$/.test(t))return 0;const simple=t.match(/^(?:消耗\s*)?(\d+(?:\.\d+)?)\s*(?:点)?\s*(?:魔力(?:值)?|MP)?$/i);if(simple)return number(simple[1]);const n=V.costOf(t,cap);return number(n)}
function interval(v){const t=plain(v);return V.cooldownOf(t)}
function parse(s){
 const clauses=plain(String(s.effect||s.description||'').replace(/<br\s*\/?>|<\/p>|<\/div>/gi,'；')).split(/[。；;\n]+/).map(v=>v.trim()).filter(Boolean);
 const effects=[],seen=new Set(),issues=[];
 for(const clause of clauses){
  let effect=null;const targetMatch=clause.match(/^(我方全体|生命比例最低的我方角色)(?:[:：])?/);const target=targetMatch?(targetMatch[1]==='我方全体'?'allAllies':'lowestAlly'):'self';const body=targetMatch?clause.slice(targetMatch[0].length).trim():clause;const mElement=body.match(/(火|水|风|雷|冰|草|地|光|暗|空数)(?:元素|属性)伤害$/);const kind=mElement?mElement[1]:/元素伤害$/.test(body)?'innate':'';const normalized=mElement?body.replace(/(火|水|风|雷|冰|草|地|光|暗|空数)(?:元素|属性)伤害$/,'元素伤害'):body;
  const fm=V.inferFormula({effect:normalized}),keys=Object.keys(fm);
  if(keys.length===1){const k=keys[0],f=fm[k],p=number(f.percent,100000);if(fields.includes(k)&&p!==null)effect={type:k,stat:f.stat,percent:p}}
  if(!effect){const x=V.inferSkill({effect:normalized},{});if(x.complete){const k=Object.keys(x.evidence)[0];if(fields.includes(k)&&number(x.fields[k])!==null)effect={type:k,value:Number(x.fields[k])}}}
  if(!effect){const m=body.match(/^(?:自身)?(攻击力|防御力)提高\s*(\d+(?:\.\d+)?)\s*%\s*[,，]\s*持续\s*(\d+)\s*回合$/);if(m&&number(m[2],1000)!==null&&Number(m[3])>=1&&Number(m[3])<=120)effect={type:'buff',stat:m[1]==='攻击力'?'attack':'defense',percent:Number(m[2]),duration:Number(m[3])}}
  if(!effect){issues.push('未识别效果：'+clause.slice(0,120));continue}
  if(target!=='self'){if(!['heal','shield','manaGain','buff'].includes(effect.type)||/自身/.test(body)){issues.push('不支持该队伍目标：'+clause);continue}effect.target=target}
  if(effect.type==='damage'&&kind)effect.element=kind;
  const key=(effect.type==='buff'?'buff:'+effect.stat:effect.type);
  if(seen.has(key))issues.push('重复效果：'+key);else{seen.add(key);effects.push(effect)}
 }
 if(!effects.length)issues.push('缺少可执行效果');
 return {effects,issues};
}
function officialSlaytia(c,snapshot){
 const catalog=typeof module==='object'&&module.exports?require('./astral-official-catalog.js'):globalThis.AstralOfficialCatalog;
 const r2=c?.id==='CHR-900001'&&c.revision===2&&c.slaytiaRules==='slaytia-r2/1';
 const kit=r2?catalog?.slaytiaR2Skills:catalog?.slaytiaSkills;
 const mp=number(snapshot?.base?.mp);
 if(!kit||mp===null||!catalog.matchesSlaytiaArchive(c))return null;
 const talents=c.combat?.talents;
 const unlocked=name=>Array.isArray(talents)&&talents.some(t=>t?.active===true&&t.name===name);
 const skills=kit.map((k,i)=>{
  const effects=[{type:'damage',stat:'attack',percent:k.percent*(i===3&&unlocked('裂界神辉')?1.2:1),element:'空数'}];
  if(i===0)effects.push({type:'manaGain',value:Math.round(mp*.05),fixedRecovery:true});
  if(i===2&&!r2)effects.push({type:'buff',stat:'attack',percent:unlocked('星间回响')?25:18,duration:1});
  return {slot:slots[i],name:k.name,cost:Math.round(mp*k.costPct*(i===1&&unlocked('空枢行迹')?0.85:1)/100),cooldown:Math.max(0,k.cooldown-1),
   hits:i===1?5:1,...(r2?{slaytiaR2:{revision:'slaytia-r2/1',slot:i,resonance:unlocked('星间回响')?25:18,ultimateMultiplier:unlocked('裂界神辉')?1.2:1,...(i===3&&snapshot.weaponUltimate?{weaponUltimate:snapshot.weaponUltimate}:{})}}:{}),minAction:1,effects,enabled:true,issues:[],source:'斯蕾缇娅官方技能'};
 });
 // The official four talents are applied above, once per effect.
 const officialNames=new Set(catalog.slaytiaTalents.map(t=>t.name));
 const combat={...c.combat,talents:Array.isArray(talents)?talents.map(t=>officialNames.has(t?.name)?{...t,active:false}:t):[]};
 return {skills,synergy:Y.compile({...c,combat},snapshot),regen:unlocked('天羽谐律')?10:0,regenSource:'斯蕾缇娅天赋',warnings:[]};
}
function compile(c,snapshot){
 const official=officialSlaytia(c,snapshot);
 if(official)return official;
 const cap=number(snapshot?.base?.mp),cfg=c?.combat?.numericDesign?.cycleV54||{},comp=c?.characterType==='companion';
 const profile=comp?c.companionProfile472||{}:c||{},raw=Array.isArray(profile.skills)?profile.skills:[],configured=!comp&&cfg.enabled===true;
 const result=slots.map((slot,i)=>{
  const s=raw[i]||{},x=configured?cfg.skills?.[String(i)]:null,confirmed=x?.conditionsConfirmed===true;
  const name=plain(s.name).slice(0,100)||slot,issues=[];
  if(!plain(s.name)&&!plain(s.effect)&&!plain(s.description))issues.push('档案技能未填写');
  if(x&&!confirmed)issues.push('V5配置触发条件尚未确认');
  const cost=confirmed&&x.cost!==undefined?number(x.cost):amount(s.cost,cap);
  const gap=confirmed&&x.interval!==undefined?number(x.interval,10000):interval(s.cooldown);
  if(cost===null)issues.push('魔力消耗不明确');if(!Number.isInteger(gap)||gap<1||gap>10000)issues.push('冷却回合不明确');
  let effects=[],minAction=1;
  if(confirmed){
   const formulas=V.inferFormula(s);const parsed=parse(s);const typed=parsed.issues.length===0?parsed.effects.find(e=>e.type==='damage')?.element:undefined;const targetOf=k=>parsed.issues.length===0?parsed.effects.find(e=>e.type===k)?.target:undefined;
   for(const k of fields){if(x[k]!==undefined){const n=number(x[k]);if(n===null)issues.push(k+' 数值无效');else if(n>0)effects.push({type:k,value:n,...(k==='damage'&&typed?{element:typed}:{}),...(targetOf(k)?{target:targetOf(k)}:{})})}
    else if(Array.isArray(x.formulaFields)&&x.formulaFields.includes(k)&&formulas[k]&&number(formulas[k].percent,100000)!==null){const f=formulas[k];effects.push({type:k,stat:f.stat,percent:Number(f.percent),...(k==='damage'&&typed?{element:typed}:{}),...(targetOf(k)?{target:targetOf(k)}:{})})}
    else issues.push(k+' 未填写（无效果填0）');
   }
   if(/我方全体|生命比例最低的我方角色|队友/.test(plain(s.effect||s.description))&&parsed.issues.length)issues.push('队伍目标尚未明确');
   if(number(x.supportTurns)!==0)issues.push('支援持续机制尚未实现或未填写');
   minAction=number(x.minRound,10000);if(!Number.isInteger(minAction)||minAction<1)issues.push('最早释放回合未确认');
   if(!effects.length)issues.push('缺少可执行效果');
  }else{const p=parse(s);effects=p.effects;issues.push(...p.issues)}
  if(effects.some(e=>e.element==='innate')&&!['火','水','风','雷','冰','草','地','光','暗','空数','木'].includes(String(profile.element||c?.element||c?.attribute||'').trim().replace(/元素$/,'')))issues.push('元素伤害需要明确角色元素');
  return {slot,name,cost:cost??0,cooldown:Number.isInteger(gap)&&gap>0?gap-1:0,minAction:minAction??1,effects,enabled:issues.length===0,issues,source:confirmed?'V5.6已确认配置':'档案明确效果'};
 });
 const regen=configured?number(cfg.manaRegen):null;
 const synergy=Y.compile(c,snapshot);return {skills:result,synergy,regen:regen??0,regenSource:regen===null?'未配置，不自动恢复':'V5.6模拟配置',warnings:['当前仅执行已支持的直接技能效果；已明确的元素伤害参与结算；普通、物理及魔法伤害未明确元素时按非元素伤害处理。已确认的动态天赋及可识别武器触发参与结算；未识别机制保留待确认。','独立行动回合冷却；初始魔力为满值。']};
}
// Only hunt encounters may substitute the existing training commands. Never
// partially interpret an invalid description or rewrite the character archive.
function compileHunt(c,snapshot,commands){
 const config=compile(c,snapshot);
 if(config.skills.some(k=>k.enabled))return config;
 const skills=config.skills.map((k,i)=>{
  const command=commands[i];
  const effects=[{type:'damage',stat:'attack',percent:command.mult*100,element:'innate'}];
  if(command.gain)effects.push({type:'manaGain',value:command.gain});
  return {slot:k.slot,name:k.name,cost:command.cost,cooldown:command.cooldown,
    minAction:1,effects,enabled:true,issues:[],generic:true,
    source:'讨伐通用指令 · '+command.name+'（原技能未确认）'};
 });
 return {...config,skills};
}
return Object.freeze({compile,compileHunt,parse});
});
