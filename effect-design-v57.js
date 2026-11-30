/* V5.7: independent numerical design suggestions; originals are never overwritten. */
(function(root){
'use strict';
const plain=v=>String(v??'').replace(/<[^>]*>/g,' ').trim();
const n=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
const round=v=>Math.round(v*100)/100;
const attrs={hp:'生命',mp:'魔力',attack:'攻击',defense:'防御',speed:'速度'};
function modelFor(c){
 if(c.characterType!=='companion')return c;
 const x=c.companionProfile472||{};
 return {...x,characterType:'companion',role:x.position||'',skills:Array.from({length:4},(_,i)=>x.skills?.[i]||{}),combat:{meta:{position:x.position||'',attackType:x.attackType||'',combatStyle:x.combatStyle||''},talents:Array.isArray(x.talents)?x.talents:[],numericDesign:x.numericDesign840||{}}};
}
function skillType(i){return ['普通攻击','主力技','衍生技','绝招'][i]}

const statNames={attack:'攻击力',defense:'防御力',hp:'最大生命值',mp:'最大魔力值',speed:'速度'};
function originalText(s){return [...new Set([s.description,s.effect].map(v=>plain(String(v??'').replace(/<br\s*\/?>|<\/p>|<\/div>/gi,'\n'))).filter(Boolean))].join('\n')}
function phaseRows(text){
 const rows=[];
 for(const m of text.matchAll(/(?:第)?([一二三四五六七八九十\d]+)(?:段|阶段)[：:]\s*([^；;。\n]+(?:[。；;]|$)?)/g)){
  const line=m[2].trim(),v=line.match(/(攻击力|防御力|最大生命值|最大魔力值|速度)(?:的)?\s*(\d+(?:\.\d+)?)\s*%/),hit=line.match(/(?:[×xX*]\s*(\d+)|(?:共|连续)\s*(\d+)\s*(?:次|段|发))/);
  if(v&&/伤害/.test(line))rows.push({label:m[1]+'段',stat:Object.keys(statNames).find(k=>statNames[k]===v[1]),percent:Number(v[2]),hits:hit?Number(hit[1]||hit[2]):1,source:line,explicit:true});
 }
 return rows;
}
function detailLines(row){
 const v=row.values||{},f=row.formula||{},lines=[];
 const suffix=row.damageElement?row.damageElement+'属性伤害':row.attackType==='物理'?'物理伤害':row.attackType==='魔法'?'魔法伤害':'伤害';
 const area=row.mechanisms?.includes('范围效果'),dot=row.mechanisms?.includes('持续伤害');
 const effect=(k)=>f[k]?statNames[f[k].stat]+'的'+f[k].percent+'%':Number.isFinite(v[k])?v[k]+'点':null;
 const damage=effect('damage');
 if(row.phases?.length){for(const p of row.phases)lines.push({label:p.label,text:statNames[p.stat]+'的'+p.percent+'% × '+p.hits+' 次'+suffix,source:p.explicit===false?'原创设计建议':'原文数值'});}
 else if(damage)lines.push({label:dot?'持续伤害':area?'范围伤害':'伤害',text:(dot?'每回合造成':area?'对范围内目标造成':'造成')+damage+suffix+(dot&&Number.isFinite(v.durationTurns)?'，持续'+v.durationTurns+'回合':''),source:f.damage?.source||'原文/固定值'});
 for(const [k,label,prefix] of [['heal','治疗','恢复'],['shield','护盾','获得'],['manaGain','魔力恢复','恢复'],['hpCost','生命消耗','消耗']]){
  const val=effect(k);if(val&&((f[k]?.percent??v[k])>0))lines.push({label,text:prefix+val+(k==='heal'||k==='hpCost'?'生命值':k==='shield'?'护盾':'魔力'),source:f[k]?.source||'固定值'});
 }
 if(row.mechanisms?.includes('位置交换'))lines.push({label:'位置交换',text:'与原设定允许的目标交换位置。',source:'原文机制'});
 if(row.mechanisms?.includes('空间传送'))lines.push({label:'空间传送',text:'按原设定的接触、目的地及中断条件进行传送。',source:'原文机制'});
 if(Number.isFinite(v.rangeMeters))lines.push({label:'作用范围',text:v.rangeMeters+'米（范围形状及含义以原文为准）',source:'原文/设计参数'});
 if(Number.isFinite(v.maxTargets))lines.push({label:'最大人数',text:v.maxTargets+'人',source:'原文/设计参数'});
 if(Number.isFinite(v.maxProjectiles))lines.push({label:'投射数量',text:'最多'+v.maxProjectiles+'发；不默认全部命中或倍率相乘。',source:'原文/设计参数'});
 if(Number.isFinite(v.controlTurns))lines.push({label:'控制',text:'参考持续'+v.controlTurns+'回合，触发及抗性规则以原文为准。',source:'设计建议'});
 if(row.mechanisms?.includes('可中断'))lines.push({label:'中断机制',text:'保留原文规定的中断条件及结果。',source:'原文机制'});
 return lines;
}

function skillSuggestions(c){
 c=modelFor(c);
 const companion=c.characterType==='companion',api=root.aiyerCombatAdapterV52,stats=api.resolveStats(c,{}),role=plain(c.combat?.meta?.position||c.role),race=plain(c.race),attackType=plain(c.combat?.meta?.attackType||c.profilePosition);
 const templates={普通攻击:[1,0,1,.03],主力技:[2,.10,3,.10],衍生技:[1.45,.06,2,.07],绝招:[4,.25,6,.22]};
 const source=c.skills||[];const active=source.length>=5?[source[0],source[1],source[2],source[4]]:source;
 const mana=stats.mp??1000, provisionalMana=stats.mp===null;
 return Array.from({length:4},(_,i)=>{
  const s=active[i]||{},type=skillType(i,companion),group=type.startsWith('衍生技')?'衍生技':type,t=templates[group];
  const text=originalText(s),name=plain(s.name)||'未设置',formula=api.inferFormula(s),inferred=api.inferSkill(s,stats),values={},issues=[],evidence=[],mechanisms=[],suggestedFormula={};
  if(name==='未设置'&&!text)return {slot:i,type,name,values,issues:['未填写技能'],evidence,mechanisms};
  const complex=/若|当|概率|每次|叠层|叠加|触发|连击|召唤|持续|每回合|额外|根据/.test(text);
  const damage=/伤害|斩击|射击|打击|攻击敌/.test(text),heal=/治疗|恢复生命|回复生命/.test(text),shield=/护盾|屏障/.test(text),control=/眩晕|冻结|沉默|束缚|击退|控制/.test(text),dot=/持续伤害|每回合.{0,12}伤害|灼烧|中毒/.test(text),summon=/召唤/.test(text),buff=/增益|强化|提升|减伤/.test(text),regen=/恢复魔力|回复魔力|回魔/.test(text),chain=/连击|追加|连锁|衍生|触发/.test(text);
  for(const [ok,k] of [[damage,'伤害'],[heal,'治疗'],[shield,'防护'],[control,'控制'],[dot,'持续伤害'],[summon,'召唤'],[buff,'增益'],[regen,'资源恢复'],[chain,'连锁触发']])if(ok)mechanisms.push(k);
  const teleport=/传送|瞬移|空间转移/.test(text),swap=/交换位置|互换位置|置换/.test(text),area=/范围内|覆盖面积|圆形|范围伤害|群体/.test(text),interrupt=/打断|中断/.test(text);
  if(teleport)mechanisms.push('空间传送');if(swap)mechanisms.push('位置交换');if(area)mechanisms.push('范围效果');if(interrupt)mechanisms.push('可中断');
  const range=text.match(/(\d+(?:\.\d+)?)\s*(?:m\b|米)/i),targets=text.match(/(?:最多(?:传送|选择|影响)?|至多)\s*(\d+)\s*(?:人|个目标)/),shots=text.match(/(?:最多(?:同时)?(?:投掷|发射|释放)?|至多)\s*(\d+)\s*(?:发|枚|段)/);
  if(range)values.rangeMeters=Number(range[1]);if(targets)values.maxTargets=Number(targets[1]);if(shots)values.maxProjectiles=Number(shots[1]);
  const count=Math.max(1,[damage,heal,shield,control,dot,summon,buff,regen].filter(Boolean).length),share=1/Math.sqrt(count);
  const costText=plain(s.cost).normalize('NFKC'), pctMatch=costText.match(/^(?:消耗\s*)?(?:(?:最大)?魔力(?:值|上限)?(?:的)?\s*)?(\d+(?:\.\d+)?)\s*%(?:\s*(?:最大)?魔力(?:值|上限)?)?$/);
  const fixed=api.costOf(costText,mana),interval=api.cooldownOf(s.cooldown);
  const costPercent=pctMatch?Number(pctMatch[1]):teleport?20:swap?5:group==='普通攻击'?0:round(Math.min(.45,t[1]*(summon?1.25:1)*(area?1.2:1)*(count>1?1.15:1))*100);
  if(fixed!==null&&!pctMatch){values.cost=Math.ceil(fixed);evidence.push('沿用原技能消耗')}
  else {values.cost=Math.ceil(mana*costPercent/100);evidence.push('魔力消耗建议：'+mana+' × '+costPercent+'% = '+values.cost+' 点'+(provisionalMana?'（暂用参考魔力1000，非人物实际属性）':''));if(costText&&!pctMatch)issues.push('原消耗机制保留：'+costText+'；以上为独立设计建议');}
  if(interval!==null){values.interval=interval;evidence.push('沿用原冷却')}else {values.interval=teleport?6:swap?3:t[2]+(control||summon?1:0);if(plain(s.cooldown))issues.push('原冷却机制保留：'+plain(s.cooldown));}
  for(const [k,v] of Object.entries(inferred.fields))if(k!=='conditionsConfirmed')values[k]=v;
  for(const [k,f] of Object.entries(formula)){const v=api.formulaValue(f,stats);suggestedFormula[k]={stat:f.stat,percent:f.percent,source:'原文'};if(v===null)issues.push(k+'：缺少对应基础属性');else values[k]=round(v)}
  function propose(k,stat,pct){if(values[k]!==undefined||formula[k])return;const p=round(pct);suggestedFormula[k]={stat,percent:p,source:'设计建议'};if(stats[stat]!==null&&stats[stat]!==undefined)values[k]=round(stats[stat]*p/100);else issues.push(k+'：缺少基础属性，仅生成倍率建议');}
  // Do not invent a replacement for explicit or conditional numeric effects.
  const safe=!/不造成|无法造成|免疫|取消伤害|禁止造成|不会造成|不能造成|无伤害/.test(text);
  if(safe){
   if(damage&&!/\d+(?:\.\d+)?\s*%[^。；]{0,12}伤害/.test(text)){const stat=/基于.{0,8}防御|防御力转化/.test(text)?'defense':/基于.{0,8}生命|生命值转化/.test(text)?'hp':'attack';propose('damage',stat,t[0]*100*share*(role.includes('输出')?1.12:1)*(stat==='hp'?.1:1)*(area?.75:1)*(dot?.65:1)*(shots?.65:1))}
   if(heal&&!/\d+(?:\.\d+)?\s*%[^。；]{0,12}生命/.test(text))propose('heal','hp',t[3]*100*share*(role.includes('治疗')?1.25:1));
   if(shield)propose('shield','defense',t[0]*125*share*(role.includes('坦克')?1.2:1));
   if(regen)propose('manaGain','mp',t[3]*50*share);
   if(control){values.controlTurns=group==='绝招'?2:1;evidence.push('控制持续回合建议（不含抗性判定）')}
  }
  if(dot){values.durationTurns=3;evidence.push('持续伤害：建议3回合；倍率按单回合参考，非总伤害')}if(complex)issues.push('复杂机制保留原文；建议数值不代表触发条件已实现');
  if(inferred.issues.length&&!safe)issues.push(...inferred.issues);
  if(!mechanisms.length)issues.push('未识别明确战斗效果');if((swap||teleport)&&!damage)evidence.push('功能型技能：不生成攻击伤害');
  if(!text)issues.push('缺少技能效果描述');
  evidence.push('技能类型：'+type+'；定位：'+(role||'未填写')+'；攻击类型：'+(attackType||'未填写'));
  const phases=phaseRows(text);if(phases.length){delete suggestedFormula.damage;delete values.damage;}const damageElement=(text.match(/(空数|火|水|风|雷|冰|草|地|光|暗)(?:系|属性)伤害/)||[])[1]||'';const row={slot:i,type,name,values,formula:suggestedFormula,issues:[...new Set(issues)],evidence,mechanisms,role,race,attackType,damageElement,originalText:text,phases};row.details=detailLines(row);return row;
 });
}

/* V5.9: original kit proposals, separate from source skill text. */
/* V5.9.2: deterministic three/four-character poetic naming, based on actual profile cues. */
function originalSkillNames(c,kit,element,variant=0){
 const source=(c.skills||[]).map(x=>plain(x.name)+' '+originalText(x)).join('；');
 const profile=[c.personality,c.story,c.details,c.race,c.affiliation,c.weaponName,c.weaponAbility,c.weaponEffect,c.weaponDescription,c.talentEffect,c.talentFree].map(plain).join('；');
 const combined=source+'；'+profile;
 const pools={
 spatial:[['隙光','流隙','空弦','虚迹'],['移星','折界','渡空','迁影'],['追隙','裂芒','逐空','回枪'],['天幕','空庭','星穹','虚界']],
 healer:[['微光','花息','晨露','柔光'],['回春','愈光','生息','清露'],['回响','续息','余辉','花信'],['新生','长春','晨曦','花海']],
 tank:[['坚锋','岩锋','守刃','铁壁'],['坚垒','护阵','磐石','守庭'],['反震','回锋','震壁','破阵'],['坚城','山岳','永垒','不移']],
 summoner:[['契光','引灵','灵印','召音'],['唤灵','契影','灵现','星契'],['灵袭','协鸣','追灵','契击'],['万灵','众契','灵庭','群星']],
 support:[['轻音','星音','鸣弦','微光'],['调律','和鸣','共振','清音'],['余音','回声','续弦','应和'],['协奏','乐章','同辉','合鸣']],
 damage:[['轻锋','流刃','迅矢','星芒'],['贯星','破锋','穿云','疾光'],['追影','回锋','逐光','续击'],['天辉','星落','长虹','破晓']]
 };
 const imagery=[[/百合|花瓣|花海|花卉|花朵/,'花'],[/月光|月亮|月华|月色/,'月'],[/星光|星辰|星辉|星空/,'星'],[/琴|乐章|音律|歌唱|旋律/,'音'],[/羽翼|翅膀|飞羽/,'羽'],[/霜|冰晶|雪/,'霜'],[/火焰|烈焰|炎/,'焰'],[/海洋|海浪|潮汐/,'潮'],[/雷电|雷鸣|闪电/,'雷'],[/风暴|微风|清风/,'风'],[/森林|藤蔓|树叶/,'叶'],[/光环|圣光|神圣/,'辉'],[/暗影|阴影|黑夜/,'影']];
 const elementMotif={火:'焰',水:'潮',风:'风',雷:'雷',冰:'霜',草:'叶',地:'岩',光:'辉',暗:'影',空数:'空'};
 const motif=imagery.find(([re])=>re.test(source))?.[1]||imagery.find(([re])=>re.test(profile))?.[1]||elementMotif[element]||(kit==='spatial'?'空':kit==='healer'?'花':'星');
 const gentle=/温柔|懒散|沉静|文静|优雅|善良/.test(profile), fierce=/冲动|傲娇|好战|勇猛|暴躁/.test(profile);
 const ending=kit==='spatial'?['轻斩','流转','逐迹','天落']:kit==='healer'?['轻语','回春','续梦','花开']:kit==='tank'?['坚守','护身','反震','镇守']:kit==='summoner'?['引契','显灵','协击','降临']:kit==='support'?['轻鸣','和鸣','回音','奏鸣']:['连击','贯击','追击','终鸣'];
 const weapon=/巨镰|战镰|镰刀/.test(combined)?'镰':/巨斧|战斧|斧/.test(combined)?'斧':/长枪|魔枪|枪矛/.test(combined)?'枪':/弓箭|长弓|弓/.test(combined)?'矢':/剑|刀刃/.test(combined)?'刃':/法杖|权杖/.test(combined)?'杖':'';
 const hash=str=>{let h=2166136261;for(const ch of str){h^=ch.codePointAt(0);h=Math.imul(h,16777619)}return h>>>0};
 const seed=hash([c.name,c.race,c.position,c.role,source,profile,element].join('|'));
 const used=new Set();
 return (pools[kit]||pools.damage).map((choices,i)=>{
  const base=choices[(seed+i*17+variant)%choices.length];
  const prefix=base.includes(motif)?base:motif+base;
  const candidates=[...(kit==='spatial'&&weapon==='枪'&&i===2?[motif==='空'?'逐空魔枪':motif+'影魔枪']:[]),...(i===0&&weapon&&kit==='damage'?[motif+weapon+'轻击']:[]),prefix+(gentle&&i===0?'语':fierce&&i===3?'破':'') ,base+ending[i],motif+ending[i]];
  const name=candidates.find(x=>/^[\u3400-\u9fff]{3,4}$/.test(x)&&!used.has(x))||['流光轻击','星辉流转','余光追迹','天穹终鸣'][i];used.add(name);return name;
 });
}


/* V6.0.6: evidence-driven character differentiation, independent of saved source records. */
function profileFeatures606(profile){
 const c=modelFor(profile),source=(c.skills||[]).map((x,i)=>({slot:i,name:plain(x.name),text:originalText(x)}));
 const ability=source.map(x=>x.name+' '+x.text).join('；');
 const weapon=[c.weaponName,c.weaponAbility,c.weaponEffect,c.weaponDescription].map(plain).join('；');
 const lore=[c.personality,c.story,c.details,c.race,c.affiliation,c.appearanceBasic,c.bodyOther].map(plain).join('；');
 const talent=[c.talentEffect,c.talentFree,c.talent,...(c.combat?.talents||[]).map(t=>[t?.name,t?.effect,t?.description].map(plain).join(' '))].map(plain).join('；');
 const evidence=[];
 const pick=(rules,text,category)=>{for(const [key,re] of rules){const m=text.match(re);if(m){evidence.push({category,key,match:m[0]});return key}}return ''};
 const weaponType=pick([['斧',/巨斧|战斧|斧/],['枪',/长枪|魔枪|枪矛|长矛/],['弓',/弓箭|长弓|弓/],['镰',/巨镰|战镰|镰刀|镰/],['剑',/巨剑|长剑|剑|刀刃/],['杖',/法杖|权杖|魔杖/],['书',/魔导书|法典|魔法书/],['乐器',/竖琴|乐器|琴/]],weapon||ability,'武器');
 const style=pick([['空间',/置换|交换位置|传送|空间|瞬移/],['召唤',/召唤|契约幻影|召唤物/],['治疗',/治疗|回复生命|恢复生命/],['防护',/护盾|屏障|格挡|减伤/],['持续',/持续伤害|灼烧|中毒|流血/],['连击',/连击|连续攻击|多段|追击/],['控制',/冻结|眩晕|束缚|沉默/],['远程',/投掷|投射|发射|射击/],['增益',/增益|强化|提升攻击/]],ability,'原技能');
 const personality=pick([['迅烈',/冲动|傲娇|勇猛|好战|暴躁/],['从容',/懒散|沉静|冷静|优雅|文静/],['温和',/温柔|善良|体贴/]],plain(c.personality),'性格');
 const imagery=pick([['花',/百合|花瓣|花海|花卉/],['月',/月光|月亮|月华|月色/],['星',/星光|星辰|星辉|星空/],['音',/音律|乐章|旋律|歌唱/],['羽',/羽翼|翅膀|飞羽/],['沙',/沙漠|沙尘|砂暴/],['晶',/晶石|水晶|星晶/]],ability+'；'+lore,'意象');
 const talentCue=pick([['魔力恢复',/恢复魔力|回复魔力|魔力获取/],['防护',/护盾|减伤|防御力/],['持续',/持续伤害|灼烧|中毒/],['连击',/追加攻击|连击|追击/],['治疗',/治疗|恢复生命/]],talent,'天赋');
 const race=plain(c.race),identity=plain(c.affiliation),element=plain(c.element||profile.element),role=plain(c.combat?.meta?.position||c.role),attackType=plain(c.combat?.meta?.attackType||c.profilePosition);
 if(race)evidence.push({category:'种族',key:race,match:race});if(identity)evidence.push({category:'身份/阵营',key:identity,match:identity});if(element)evidence.push({category:'元素',key:element,match:element});if(role)evidence.push({category:'定位',key:role,match:role});
 return {source,weaponType,style,personality,imagery,talentCue,race,identity,element,role,attackType,evidence};
}
function personalize606(row,features,stats,mana,variant=0){
 const i=row.slot,kit=row.link604?.kit||'damage',f=features,source=f.source;
 const direct=source.length>=5?[source[0],source[1],source[2],source[4]][i]:source[i];
 const weaponActions={'斧':['横斩','重斩','回旋斩','裂地斩'],'枪':['突刺','贯刺','追刺','贯空枪'],'弓':['轻射','蓄力射击','追射','箭雨'],'镰':['扫斩','弧刃斩','回镰','圆弧斩'],'剑':['轻斩','突进斩','回刃','剑光'],'杖':['魔力弹','聚能术','追踪术','魔导爆发'],'书':['符文弹','术式展开','符文追击','术式共振'],'乐器':['音波','和弦','余音','乐章']};
 const action=weaponActions[f.weaponType]?.[i];
 // Flavor and budgets are proposed, not racial rules or new canonical abilities.
 const factor=f.personality==='迅烈'?(i===3?1.10:i===1?1.05:1):f.personality==='从容'?(i===2?1.08:1):f.personality==='温和'&&(kit==='healer'||kit==='support')?1.04:1;
 const styleFactor=kit==='damage'?(f.style==='连击'&&i===2?1.12:f.style==='远程'&&i===1?1.08:f.style==='持续'&&i===3?.92:1):1;
 const variantFactor=variant?([1,1.04,.96,1.08,.92][Math.abs(variant)%5]):1;
 const scale=factor*styleFactor*variantFactor;
 for(const [k,x] of Object.entries(row.formula||{})){x.percent=round(x.percent*scale);const val=root.aiyerCombatAdapterV52.formulaValue(x,stats);if(val!==null)row.values[k]=round(val);}
 for(const p of row.phases||[])p.percent=round(p.percent*scale);
 const costFactor=f.talentCue==='魔力恢复'?1.04:f.personality==='从容'?.95:f.personality==='迅烈'?1.05:1;
 if(Number.isFinite(row.values.cost))row.values.cost=Math.ceil(row.values.cost*costFactor);
 if(kit==='damage'&&action){const first=['以'+action+'连续攻击单个敌人两次','以'+action+'对单个敌人发动强化攻击','以'+action+'发动追加攻击','以'+action+'对范围内敌人发动爆发攻击'][i];const endings=['，赋予目标1层「战技印记」，最多3层，持续3回合。','，并赋予1层战技印记。','，消耗目标1层战技印记；无印记时不可释放。','，消耗目标全部战技印记，每层使伤害倍率额外增加50个百分点。'];row.originalText=first+endings[i];}
 // Spatial constraints come from actual evidence rather than a universal ten-metre assumption.
 if(kit==='spatial'&&i===1){const swap=source.find(x=>/交换位置|互换位置|置换/.test(x.text));const match=swap?.text.match(/(\d+(?:\.\d+)?)\s*(?:米|m\b)/i);if(match){const range=Number(match[1]);row.values.rangeMeters=range;row.originalText=row.originalText.replace('10米内',range+'米内');}else row.originalText=row.originalText.replace('10米内','原设定允许范围内');if(!swap||!/打断|中断/.test(swap.text))row.originalText=row.originalText.replace('施法可被打断。','中断规则待确认。');}
 if(kit==='spatial'&&i===2){const shot=source.find(x=>/魔枪|投掷|投射/.test(x.name+' '+x.text)),m=shot?.text.match(/(?:最多(?:同时)?(?:投掷|发射|释放)?|至多)\s*(\d+)\s*(?:发|枚)/);if(m&&Number(m[1])>=1&&Number(m[1])<=100){const max=Number(m[1]);row.values.maxProjectiles=max;const count=Math.min(3,max);row.originalText=row.originalText.replace('最多释放3发','最多释放'+count+'发（原设定上限'+max+'发）');if(row.phases?.length)row.phases[0].hits=count;}}
 row.design606={version:1,features:f.evidence.map(x=>({...x})),sourceSlot:direct?.slot??null,sourceName:direct?.name||'',sourceText:direct?.text||'',multiplierScale:round(scale),costScale:round(costFactor),variant,notes:['原始设定是依据，原创机制仍是设计建议。','种族与身份仅用于背景及命名参考，不擅自赋予种族战斗加成。']};
 row.evidence.push('人物特征：'+(f.evidence.map(x=>x.category+' '+x.key).join(' / ')||'资料不足，使用基础模板'),'倍率调整：×'+round(scale)+'；消耗调整：×'+round(costFactor)+'（设计建议）');
 if(direct?.text)row.issues.push('请核对原能力的限制条件；原创方案不自动替代原始机制');
 row.details=detailLines(row);return row;
}

function redesignSkills(profile,variant=0){
 const c=modelFor(profile),api=root.aiyerCombatAdapterV52,stats=api.resolveStats(c,{}),role=plain(c.combat?.meta?.position||c.role),source=c.skills||[],text=source.map(originalText).join('；'),element=plain(c.element||profile.element),mana=stats.mp??1000;
 const features=profileFeatures606(profile);const spatial=/置换|交换位置|传送|空间|瞬移/.test(text),healer=/治疗/.test(role)||(!role&&features.style==='治疗'),tank=/坦克/.test(role)||(!role&&features.style==='防护'),summoner=/召唤/.test(role)||(!role&&features.style==='召唤'),support=/辅助/.test(role)||(!role&&features.style==='增益');
 const theme=spatial?'空间':summoner?'契约':healer?'复苏':tank?'守御':support?'共鸣':element||'战技';
 const elementName=/^(火|水|风|雷|冰|草|地|光|暗|空数)$/.test(element)?element+'属性':(/空数/.test(text)?'空数属性':'');
 const dmg=elementName+'伤害',base=[0,10,7,25],cd=[1,3,2,6];
 const kits=spatial?[
 ['空·裂隙连击','向目标释放空间裂隙，连续攻击两次。第二次命中赋予目标1层「空间印记」，最多3层，持续3回合。', 'damage', 'attack',65,2],
 ['空·相位置换','与10米内符合条件的目标交换位置，并在原位置引发空间震荡；命中带有空间印记的敌人时，额外增加1层印记。施法可被打断。','damage','attack',210,1],
 ['空·追迹魔枪','对带有空间印记的敌人释放追迹魔枪，消耗其1层印记。每次触发最多释放3发，未满足条件时不可释放。','damage','attack',78,3],
 ['空·界域天击','展开圆形空间界域，释放光柱攻击范围内敌人。消耗目标全部空间印记，每层使本次伤害倍率额外增加60个百分点。','damage','attack',480,1]
 ]:healer?[
 [theme+'·微光','攻击单个敌人，同时为生命比例最低的友方附加1层「生息」，最多3层，持续3回合。','damage','attack',85,1],
 [theme+'·回流','治疗生命比例最低的友方，并赋予1层生息。','heal','hp',12,1],
 [theme+'·回响','友方拥有生息时可释放，消耗1层生息，为其恢复生命。','heal','hp',8,1],
 [theme+'·新生','治疗全体友方，并消耗其生息，每层额外恢复施术者最大生命值的3%。','heal','hp',18,1]
 ]:tank?[
 [theme+'·反击','攻击单体敌人并获得1层「守势」，最多3层，持续3回合。','damage','defense',100,1],
 [theme+'·壁垒','为自身生成护盾并获得1层守势。','shield','defense',250,1],
 [theme+'·震荡','消耗1层守势，对单体敌人释放防御反击。','damage','defense',180,1],
 [theme+'·坚城','为自身生成护盾，消耗全部守势，每层使护盾倍率额外增加60个百分点。','shield','defense',480,1]
 ]:summoner?[
 [theme+'·引导','攻击单个敌人并积累1层「契印」，最多3层，持续3回合。','damage','attack',95,1],
 [theme+'·显现','召唤契约幻影持续3回合。幻影每回合攻击一次，按施术者攻击力计算。','damage','attack',100,1],
 [theme+'·协击','消耗1层契印，令现存幻影追加一次攻击；无幻影时不可释放。','damage','attack',160,1],
 [theme+'·共赴','消耗全部契印，令幻影与施术者共同发动一次攻击，每层使伤害倍率额外增加45个百分点。','damage','attack',420,1]
 ]:support?[
 [theme+'·标记','攻击单个敌人并施加1层「共鸣」，最多3层，持续3回合。','damage','attack',90,1],
 [theme+'·调律','使单个友方攻击力提高18%，持续3回合，并为其生成护盾。','shield','defense',150,1],
 [theme+'·回声','消耗敌人1层共鸣，对其发动追加攻击。','damage','attack',150,1],
 [theme+'·协奏','为全体友方恢复魔力，并使其攻击力提高25%，持续3回合。','manaGain','mp',12,1]
 ]:[
 [theme+'·连击','连续攻击单个敌人两次，赋予目标1层「战技印记」，最多3层，持续3回合。','damage','attack',60,2],
 [theme+'·贯击','对单个敌人发动强化攻击，并赋予1层战技印记。','damage','attack',260,1],
 [theme+'·追击','消耗目标1层战技印记，发动追加攻击；无印记时不可释放。','damage','attack',180,1],
 [theme+'·终式','对范围内敌人发动爆发攻击，消耗目标全部战技印记，每层使伤害倍率额外增加50个百分点。','damage','attack',520,1]
 ];
 const names=originalSkillNames(c,spatial?'spatial':healer?'healer':tank?'tank':summoner?'summoner':support?'support':'damage',element,variant);
 return kits.map(([_oldName,originalText,k,stat,percent,hits],i)=>{
 const name=names[i];
 const link604=linkRule604(spatial?'spatial':healer?'healer':tank?'tank':summoner?'summoner':support?'support':'damage',i);
 const values={cost:Math.ceil(mana*base[i]/100),interval:cd[i]},formula={[k]:{stat,percent,source:'原创设计建议'}};
 const val=api.formulaValue(formula[k],stats);if(val!==null)values[k]=round(val*hits);
 const row={slot:i,type:skillType(i),name,originalText,values,formula,link604,mechanisms:['原创重构'],issues:['原创机制尚未接入战斗模拟，需确认平衡及与原世界观的一致性'],evidence:['依据：'+(role||'未指定定位')+'；'+theme+'机制；'+(stats.mp===null?'暂用参考魔力1000':'已保存基础魔力')],damageElement:elementName.replace('属性',''),attackType:plain(c.combat?.meta?.attackType||c.profilePosition),phases:[]};
 if(hits>1){row.phases=[{label:'每次攻击',stat,percent,hits,source:'原创设计',explicit:false}];delete row.formula[k];delete row.values[k]}
 if(summoner&&i===1&&!spatial&&!healer&&!tank){row.mechanisms.push('持续伤害');row.values.durationTurns=3}
 return personalize606(row,features,stats,mana,variant);
 });
}

function talentSuggestions(c){
 const f=profileFeatures606(c),m=modelFor(c),role=f.role,style=f.style||f.talentCue,element=f.element;
 const prefix=({火:'焰',水:'澜',风:'风',雷:'雷',冰:'霜',草:'翠',地:'岩',光:'辉',暗:'月',空数:'星'})[element]||f.imagery||'星';
 const motif=f.imagery||prefix,weapon=f.weaponType||'灵';
 const core={
 空间:['空间回响','释放具有空间移动效果的技能后，下一次攻击伤害提高',18,'damage'],
 召唤:['契灵共鸣','自身召唤物存在期间，自身攻击力提高',16,'attack'],
 治疗:['生息回流','主动治疗友方后，自身下一次治疗量提高',18,'heal'],
 防护:['坚壁回响','自身护盾存在期间，受到伤害降低',14,'reduce'],
 持续:['余烬延绵','目标处于自身施加的持续伤害状态时，对其伤害提高',16,'damage'],
 连击:['连势追锋','连续两回合使用攻击技能后，下一次攻击伤害提高',20,'damage'],
 控制:['静域封印','对处于自身施加控制状态的目标造成的伤害提高',16,'damage'],
 远程:['远星贯矢','使用远程攻击技能后，下一次攻击伤害提高',16,'damage'],
 增益:['辉印共振','自身主动施加增益后，下一次攻击伤害提高',16,'damage'],
 魔力恢复:['灵泉回响','主动恢复魔力后，下一次技能消耗降低',15,'cost']
 }[style]||({坦克:['坚守之心','生命低于50%时，受到伤害降低',14,'reduce'],治疗:['温辉续生','主动治疗时，治疗量提高',15,'heal'],辅助:['协奏星辉','主动施加增益后，下一次技能消耗降低',12,'cost'],召唤:['契灵守望','使用召唤技能后，下一次攻击伤害提高',16,'damage']}[role])||['战意初鸣','使用攻击技能后，下一次攻击伤害提高',15,'damage'];
 const second=role==='坦克'?['坚阵守心','防御力提高',12,'defense']:role==='治疗'||role==='辅助'?['灵脉流转','最大魔力提高',12,'mp']:role==='召唤'?['契印蓄能','最大魔力提高',14,'mp']:['锋意凝聚','攻击力提高',12,'attack'];
 const third=f.personality==='迅烈'?['疾意奔流','战斗开始后的前两回合，速度提高',15,'speed']:f.personality==='从容'?['静心凝息','每回合结束时，若本回合未使用绝招，恢复最大魔力的',4,'mana']:['星息循环','每三回合结束时，恢复最大魔力的',5,'mana'];
 const fourth=role==='坦克'?['终幕守望','首次生命低于30%时，获得最大生命值的',18,'shield']:role==='治疗'?['长夜回春','首次生命低于30%时，恢复最大生命值的',18,'healSelf']:role==='辅助'?['协律终章','释放绝招后，下一次技能消耗降低',20,'cost']:['星辉终章','释放绝招后，下一次攻击伤害提高',22,'damage'];
 return [core,second,third,fourth].map((t,i)=>{const conditional=i!==1, name=(i===0?prefix+t[0].slice(1):i===1?weapon+t[0].slice(1):i===2?motif+t[0].slice(1):prefix+t[0].slice(1));const suffix=t[3]==='mana'?'魔力。':t[3]==='shield'?'护盾，持续2回合。':t[3]==='healSelf'?'生命值。':'。';return {slot:i,name,active:false,values:conditional?{}:{[t[3]]:t[2]},effect:t[1]+t[2]+'%'+suffix,mechanism:{kind:t[3],percent:t[2],conditional},evidence:f.evidence.map(x=>x.category+'：'+x.match),issues:[],design884:true,role,race:f.race}});
}

const fields={rangeMeters:'作用范围（米，按原文）',maxTargets:'最大人数',maxProjectiles:'最大投射物数量',durationTurns:'持续回合（建议）',cost:'魔力消耗（整数点）',costPercent:'魔力消耗比例 %',damagePercent:'伤害倍率 %',healPercent:'治疗倍率 %',shieldPercent:'护盾倍率 %',manaGainPercent:'回魔倍率 %',controlTurns:'控制持续回合',interval:'释放间隔（冷却+1）',damage:'伤害',heal:'治疗',shield:'护盾',manaGain:'回魔',hpCost:'生命消耗',supportTurns:'支援回合',minRound:'最早释放回合',...attrs};

/* V6.0.1: forty scalable elemental icons, mechanism-aware overlays, per-profile uploads. */
const iconElements601={
 火:['#6b2934','#ffd1a0','M32 8Q38 22 45 30Q57 48 32 56Q8 52 17 32Q19 40 25 38Q20 23 32 8Z'],
 水:['#205b91','#a5f1ff','M32 7Q25 22 14 36Q8 55 32 56Q56 55 50 36Q39 21 32 7Z M17 42Q32 34 47 42'],
 风:['#216a70','#b8ffe3','M8 24H40Q55 24 48 13Q43 8 38 15 M7 34H53Q60 34 55 43 M12 44H33Q46 44 40 55'],
 雷:['#51428c','#e7d3ff','M36 5L13 35H30L25 59 51 26H34Z'],
 冰:['#28638d','#d8faff','M32 7V57 M10 19L54 45 M10 45L54 19 M25 12L32 19 39 12 M25 52L32 45 39 52'],
 草:['#356a47','#e0ffb1','M13 50Q10 14 53 10Q54 49 13 50Z M13 50L44 20 M26 37L25 24 M34 29L46 30'],
 地:['#75543a','#ffe1ae','M8 49L24 18 33 32 43 10 57 49Z M16 49H48 M29 49L33 39 42 49'],
 光:['#4d6c98','#fff2b8','M32 6L39 25 58 32 39 39 32 58 25 39 6 32 25 25Z M32 19V45 M19 32H45'],
 暗:['#39294e','#d8c5ff','M42 8A25 25 0 1 0 57 43Q20 51 42 8Z M47 13L52 18 47 23 42 18Z'],
 空数:['#354b87','#cde3ff','M32 7L55 20V44L32 57 9 44V20Z M9 20L32 33 55 20 M32 33V57 M21 14L44 27V50']
};
const roleArt601=[
 'M12 49L42 16 51 12 48 23 19 55Z M11 37L27 53',
 'M8 32A24 24 0 0 1 56 32 M56 32A24 24 0 0 1 8 32 M32 4V11 M32 53V60',
 'M6 44L20 18 25 35 43 11 39 33 58 25 M10 55L24 45 M43 52L55 41',
 'M32 3L38 22 61 32 38 42 32 61 25 42 3 32 25 22Z'
];
function iconMotif601(row,model){
 const t=[row?.name,row?.originalText,model?.weaponName,model?.weaponDescription,model?.weaponEffect].map(plain).join(' ');
 if(/传送|置换|空间|瞬移/.test(t))return 'M16 32A16 16 0 1 0 48 32A16 16 0 1 0 16 32 M7 32H20 M44 32H57';
 if(/治疗|恢复生命|治愈/.test(t))return 'M27 19H37V27H45V37H37V45H27V37H19V27H27Z';
 if(/护盾|壁垒|屏障/.test(t))return 'M32 14L48 20V33Q48 45 32 52Q16 45 16 33V20Z';
 if(/魔枪|长枪|枪矛|投掷/.test(t))return 'M14 50L46 18 M39 13L53 11 51 25Z';
 if(/巨斧|战斧/.test(t))return 'M16 52L42 16 M30 14Q47 5 55 23L41 32Z';
 if(/弓箭|长弓|射箭/.test(t))return 'M17 12Q58 32 17 52L31 32Z M10 32H55';
 if(/剑|刀刃|斩击/.test(t))return roleArt601[0];
 return '';
}

/* V6.0.2: presentation-only aggregation, preserving each attribute basis. */
function phaseTotals602(phases){
 const totals={};
 for(const p of phases||[]){if(!statNames[p.stat]||!Number.isFinite(p.percent)||p.percent<0||!Number.isInteger(p.hits)||p.hits<1)return null;totals[p.stat]=round((totals[p.stat]||0)+p.percent*p.hits)}
 return totals;
}
const keyword602={
 '空间印记':'角色专属状态；叠加、消耗、上限及触发条件以本技能文字为准。',
 '战技印记':'用于关联技能的状态；是否消耗以及持续时间由技能设计决定。',
 '印记':'用于记录目标或角色的状态，不默认叠加或造成伤害。',
 '生息':'治疗体系的专属状态，具体效果以技能描述为准。',
 '守势':'防御体系的专属状态，具体效果以技能描述为准。',
 '契印':'召唤体系的专属状态，具体效果以技能描述为准。',
 '共鸣':'技能联动状态，具体效果以技能描述为准。',
 '持续伤害':'按技能指定的周期产生伤害，不能直接等同于单次攻击。',
 '位置交换':'按技能条件交换位置，不默认附带伤害。',
 '空间传送':'按技能条件进行空间移动。',
 '可中断':'施法可能受指定条件打断，具体规则以技能描述为准。',
 '护盾':'用于承受伤害的防护效果，结算优先级以战斗规则为准。',
 '控制':'限制目标行动或状态的效果，不默认无视抗性。',
 '连锁触发':'满足指定条件后触发其他效果，不等于自动释放。',
 '召唤':'产生召唤单位或效果，具体属性和行动机制以技能设计为准。'
};
function mechanismKeys602(row){
 const t=[row.originalText,...(row.mechanisms||[])].map(plain).join(' ');
 const keys=Object.keys(keyword602).filter(k=>t.includes(k));
 return keys.filter(k=>k!=='印记'||!keys.some(x=>x!=='印记'&&x.endsWith('印记')));
}

const artPackKey878='astral-element-skill-art-v1';
const artElements878=['火','水','风','雷','冰','草','地','光','暗','空数'];
let artPack878=null;
function validateArt878(pack){if(pack?.format!=='astral-element-art'||pack.version!==1||!pack.icons)throw Error('不是有效的十元素技能图标资源包');const icons={};for(const k of artElements878){const list=pack.icons[k];if(!Array.isArray(list)||list.length!==4||!list.every(v=>typeof v==='string'&&v.length<100000&&/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(v)))throw Error('图标资源缺失或格式错误：'+k);icons[k]=list.slice()}return {format:pack.format,version:1,icons}}
try{const raw=localStorage.getItem(artPackKey878);if(raw)artPack878=validateArt878(JSON.parse(raw))}catch{}
function normalizeArtElement878(value){let v=String(value??'').trim().replace(/(?:元素|属性)$/,'');v=({木:'草',岩:'地',月:'暗'})[v]||v;return artElements878.includes(v)?v:''}
function refreshArt878(){for(const n of document.querySelectorAll('[data-art-status878]'))n.textContent='已加载十元素40款图标，自动匹配角色元素。';for(const e of document.querySelectorAll('[data-art878]')){const [k,i]=e.dataset.art878.split(':');const src=artPack878?.icons?.[k]?.[Number(i)];if(!src)continue;const im=document.createElement('img');im.src=src;im.alt='';e.replaceChildren(im)}}
function artPackControls878(section){const wrap=document.createElement('details');wrap.className='v830-personal';const summary=document.createElement('summary');summary.textContent='十元素技能图标资源';const note=document.createElement('p');note.dataset.artStatus878='';note.textContent=artPack878?'已安装十元素40款图标，自动匹配角色元素。':'正在加载内置资源；若加载失败，可手动导入。';const picker=document.createElement('input');picker.type='file';picker.accept='.json,application/json';picker.setAttribute('aria-label','导入十元素技能图标资源包');picker.onchange=async()=>{try{const f=picker.files[0];if(!f)return;if(f.size>4*1024*1024)throw Error('资源包超过4MB');const pack=validateArt878(JSON.parse(await f.text()));localStorage.setItem(artPackKey878,JSON.stringify(pack));artPack878=pack;refreshArt878();note.textContent='已安装40款图标；切换角色元素时自动匹配。'}catch(e){note.textContent='导入失败：'+e.message}finally{picker.value=''}};wrap.append(summary,note,picker);section.append(wrap)}
fetch('./assets/astral-element-skill-art.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(p=>{if(p&&!artPack878){artPack878=validateArt878(p);refreshArt878()}}).catch(()=>{});
function skillArt600(i,element,row,model,custom){
 const [a,b,motif]=iconElements601[element]||iconElements601['空数'];
 const e=document.createElement('span');e.className='v60-icon'+(i===3?' v601-ultimate':'');e.setAttribute('aria-hidden','true');
 if(typeof custom==='string'&&/^data:image\/(?:png|jpeg|webp);base64,/.test(custom)){const im=document.createElement('img');im.src=custom;im.alt='';e.append(im);return e;}
 const artElement=normalizeArtElement878(element);if(artElement){e.dataset.art878=artElement+':'+i;const src=artPack878?.icons?.[artElement]?.[i];if(src){const im=document.createElement('img');im.src=src;im.alt='';e.append(im);return e;}}
 const special=iconMotif601(row,model),frame=i===3?'#f8d38b':b;
 e.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="9" fill="'+a+'"/><path d="M0 44L44 0H64V20L20 64H0Z" fill="#fff" opacity=".09"/><circle cx="32" cy="32" r="25" fill="none" stroke="'+frame+'" opacity=".23"/><path d="'+roleArt601[i%4]+'" fill="none" stroke="'+frame+'" stroke-width="1.5" opacity=".5"/><g fill="none" stroke="'+b+'" stroke-linejoin="round" stroke-linecap="round"><path d="'+motif+'" stroke-width="'+(special?'1.6':'2.8')+'" opacity="'+(special?'.5':'1')+'"/>'+(special?'<path d="'+special+'" stroke-width="2.8"/>':'')+'</g><rect x="2.5" y="2.5" width="59" height="59" rx="7" fill="none" stroke="'+frame+'" stroke-width="'+(i===3?'2':'1')+'"/><path d="M7 7H16M7 7V16M57 57H48M57 57V48" stroke="'+frame+'" stroke-width="2"/></svg>';return e;
}
function iconUpload601(file){
 return new Promise((resolve,reject)=>{
  if(!file||!/^image\/(?:png|jpeg|webp)$/.test(file.type)||file.size>8*1024*1024){reject(Error('请选择8MB以内的 PNG、JPEG 或 WebP 图片'));return}
  const url=URL.createObjectURL(file),im=new Image();
  im.onload=()=>{try{const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d');const size=Math.min(im.naturalWidth,im.naturalHeight);if(!size)throw Error('图片尺寸无效');ctx.drawImage(im,(im.naturalWidth-size)/2,(im.naturalHeight-size)/2,size,size,0,0,256,256);resolve(canvas.toDataURL('image/webp',.86))}catch(e){reject(e)}finally{URL.revokeObjectURL(url)}};
  im.onerror=()=>{URL.revokeObjectURL(url);reject(Error('图片无法读取'))};im.src=url;
 });
}

/* V6.0.3: non-destructive growth preview; Lv.1 values remain authoritative. */
function growth603(row,level){
 const lv=Math.max(1,Math.min(10,Math.trunc(Number(level)||1))),step=lv-1;
 const type=row.type||skillType(row.slot),rates={'普通攻击':.035,'主力技':.05,'衍生技':.045,'绝招':.06};
 const rate=rates[type]??.05, factor=1+step*rate, out={...row,values:{...row.values},formula:{},phases:[]};
 for(const [k,f] of Object.entries(row.formula||{})){const eligible=['damage','heal','shield','manaGain'].includes(k);out.formula[k]={...f,percent:Number.isFinite(f.percent)&&eligible?round(f.percent*factor):f.percent};if(eligible&&Number.isFinite(row.values?.[k]))out.values[k]=round(row.values[k]*factor)}
 for(const k of ['damage','heal','shield','manaGain'])if(!row.formula?.[k]&&Number.isFinite(row.values?.[k]))out.values[k]=round(row.values[k]*factor);
 out.phases=(row.phases||[]).map(p=>({...p,percent:Number.isFinite(p.percent)?round(p.percent*factor):p.percent}));
 // Costs are fixed in Lv.1 integer points. No automatic change to conditional mechanics.
 return out;
}
function growthMetrics603(row,lv){
 const x=growth603(row,lv), metrics=[];
 for(const [k,f] of Object.entries(x.formula||{}))if(['damage','heal','shield','manaGain'].includes(k)&&Number.isFinite(f.percent))metrics.push({key:k,label:(fields[k]||k)+' · '+statNames[f.stat],value:f.percent,unit:'%'});
 for(const k of ['damage','heal','shield','manaGain'])if(!x.formula?.[k]&&Number.isFinite(x.values?.[k])&&x.values[k]>0)metrics.push({key:k,label:fields[k]||k,value:x.values[k],unit:'点'});
 const totals=phaseTotals602(x.phases);if(totals)for(const [stat,value] of Object.entries(totals))metrics.push({key:'phase:'+stat,label:'分段合计 · '+statNames[stat],value,unit:'%'});
 return metrics;
}


/* V6.0.4: explicit design linkage for generated kits; conservative evidence for old records. */
const linkKits604={
 spatial:{resource:'空间印记',scope:'同一敌方目标',cap:3,duration:3,steps:[{gain:1,when:'第二次攻击命中'},{gain:1,requires:1,when:'命中已有印记的敌人'},{consume:1,requires:1,when:'目标持有印记'},{consume:'all',bonus:60,bonusStat:'attack',when:'消耗该目标全部印记'}]},
 healer:{resource:'生息',scope:'同一友方目标',cap:3,duration:3,steps:[{gain:1,when:'生命比例最低的友方'},{gain:1,when:'生命比例最低的友方'},{consume:1,requires:1,when:'友方持有生息'},{consume:'all',bonus:3,bonusStat:'hp',when:'逐名友方消耗生息'}]},
 tank:{resource:'守势',scope:'施术者自身',cap:3,duration:3,steps:[{gain:1},{gain:1},{consume:1,requires:1},{consume:'all',bonus:60,bonusStat:'defense'}]},
 summoner:{resource:'契印',scope:'契印持有者未明确，需确认',cap:3,duration:3,steps:[{gain:1},{summon:true,when:'召唤幻影，持续3回合'},{consume:1,requires:1,requiresSummon:true},{consume:'all',bonus:45,bonusStat:'attack',requiresSummon:true,when:'幻影与施术者协同'}]},
 support:{resource:'共鸣',scope:'同一敌方目标',cap:3,duration:3,steps:[{gain:1},{when:'友方攻击增益与护盾'},{consume:1,requires:1},{when:'全体友方恢复魔力及攻击增益'}]},
 damage:{resource:'战技印记',scope:'同一敌方目标',cap:3,duration:3,steps:[{gain:1},{gain:1},{consume:1,requires:1},{consume:'all',bonus:50,bonusStat:'attack'}]}
};
function linkRule604(kit,i){
 const k=linkKits604[kit];if(!k||!k.steps[i])return null;
 return {kit,resource:k.resource,scope:k.scope,cap:k.cap,duration:k.duration,...k.steps[i]};
}
function linkage604(rows){
 const items=(rows||[]).map((row,i)=>({row,i,rule:row.link604||null,keys:mechanismKeys602(row)}));
 const resources=[...new Set(items.flatMap(x=>x.rule?[x.rule.resource]:x.keys.filter(k=>['空间印记','战技印记','印记','生息','守势','契印','共鸣'].includes(k))))];
 return {items,resources,explicit:items.length>0&&items.every(x=>x.rule&&x.rule.resource===items[0].rule?.resource)};
}
function linkAction604(rule,stacks,summon){
 if(!rule)return {label:'待人工确认',blocked:true,after:stacks,bonus:0};
 if(rule.kit==='spatial'&&rule.gain&&rule.requires&&stacks<rule.requires)return {label:'无额外叠层',blocked:false,after:stacks,bonus:0};
 if((rule.requires||0)>stacks||rule.requiresSummon&&!summon)return {label:'条件未满足',blocked:true,after:stacks,bonus:0};
 const spent=rule.consume==='all'?stacks:rule.consume||0;
 return {label:rule.gain?'积累 '+rule.gain+' 层':rule.consume==='all'?'消耗全部':rule.consume?'消耗 '+rule.consume+' 层':rule.summon?'召唤幻影':'独立效果',blocked:false,after:Math.max(0,Math.min(rule.cap,stacks-spent+(rule.gain||0))),bonus:spent*(rule.bonus||0)};
}


/* V6.0.5: local drafts, immutable locked slots, named snapshots. */
const clone605=x=>JSON.parse(JSON.stringify(x));
function mergeLocked605(previous,generated){
 return generated.map((row,i)=>previous?.[i]?.locked605?clone605(previous[i]):row);
}
function singleSkill605(profile,rows,i){
 if(!rows?.[i]||rows[i].locked605)return null;
 const old=rows[i],used=new Set(rows.filter((_,j)=>j!==i).map(r=>r.name));
 let candidate=null;
 for(let attempt=1;attempt<=4;attempt++){
  const variant=(Number(old.variant605)||0)+attempt;
  const next=redesignSkills(profile,variant)[i];
  if(!next)continue;
  if(old.link604&&next.link604?.kit!==old.link604.kit)return null;
  if(next.name!==old.name&&!used.has(next.name)){candidate={...next,variant605:variant};break}
 }
 if(!candidate)return null;
 candidate.level603=old.level603||1;
 candidate.locked605=false;
 return candidate;
}
function validSkills605(rows){
 return Array.isArray(rows)&&rows.length===4&&rows.every(r=>r&&r.values&&Object.values(r.values).every(v=>Number.isFinite(v)&&v>=0)&&Object.entries(r.values).every(([k,v])=>!['cost','interval','durationTurns','controlTurns','maxTargets','maxProjectiles','supportTurns','minRound'].includes(k)||Number.isInteger(v))&&(!('interval' in r.values)||r.values.interval>=1)&&Object.values(r.formula||{}).every(f=>Number.isFinite(f.percent)&&f.percent>=0)&&(r.phases||[]).every(p=>Number.isFinite(p.percent)&&p.percent>=0&&Number.isInteger(p.hits)&&p.hits>=1));
}
function normalizePlans605(raw){
 return (Array.isArray(raw)?raw:[]).filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&validSkills605(p.rows)).slice(0,12);
}


/* V6.0.7: conservative talent evidence and bounded mana-only rotation preview. */
function synergy607(profile,rows){
 const c=modelFor(profile),slots=c.combat?.talents||[];
 return Array.from({length:4},(_,i)=>{
  const t=slots[i]||{},text=[t.bonus,t.effect,t.description].map(plain).filter(Boolean).join('；'),active=t.active===true;
  const cues=[['魔力续航',/魔力|回魔|消耗/],['攻击协同',/攻击|伤害|暴击|连击|追击/],['防护协同',/防御|护盾|减伤/],['治疗协同',/治疗|生命恢复|恢复生命/],['状态触发',/印记|共鸣|叠加|触发|召唤/]];
  const matches=cues.filter(([k,re])=>re.test(text)).map(([k])=>k);
  const linked=(rows||[]).filter(r=>{const f=r.formula||{},v=r.values||{},desc=r.originalText||'';return matches.some(k=>k==='魔力续航'?(v.cost>0||f.manaGain||v.manaGain>0):k==='攻击协同'?(f.damage||v.damage>0||r.phases?.length):k==='防护协同'?(f.shield||v.shield>0||f.damage?.stat==='defense'):k==='治疗协同'?(f.heal||v.heal>0):/印记|共鸣|叠加|触发|召唤|守势|生息|契印/.test(desc))}).map(r=>r.slot);
  const conditional=/若|当|每次|概率|叠加|触发|命中|持续|冷却|首次|之后/.test(text);
  return {slot:i,name:plain(t.name)||'天赋 '+(i+1),configured:!!(plain(t.name)||text),active,text,matches,linked,conditional};
 });
}
function manaPreview607(rows,{cap,regen=0,rounds=12,priority=[3,1,2,0]}={}){
 if(!Number.isFinite(cap)||cap<=0||!Number.isFinite(regen)||regen<0||!Array.isArray(rows)||rows.length!==4)return null;
 if(rows.some(r=>!Number.isInteger(r.values?.cost)||r.values.cost<0||!Number.isInteger(r.values?.interval)||r.values.interval<1))return null;
 rounds=Math.max(1,Math.min(30,Math.trunc(rounds)||12));let mp=cap,spent=0,recovered=0,wait=0,blockedMana=0;const ready=[1,1,1,1],trace=[],counts=[0,0,0,0];
 for(let turn=1;turn<=rounds;turn++){
  const before=mp,available=priority.filter(i=>rows[i]&&ready[i]<=turn);
  const chosen=available.find(i=>rows[i].values.cost<=mp);
  if(available.length&&chosen!==available[0])blockedMana++;
  if(chosen!==undefined){const cost=rows[chosen].values.cost;mp-=cost;spent+=cost;counts[chosen]++;ready[chosen]=turn+rows[chosen].values.interval;}else wait++;
  const gain=Math.min(regen,cap-mp);mp+=gain;recovered+=gain;trace.push({turn,slot:chosen??null,before,after:mp});
 }
 return {cap,regen,rounds,spent,recovered,remaining:mp,average:round(spent/rounds),counts,wait,blockedMana,trace};
}

function mount(host,c,invalidate){
 const a887=document.createElement('style');a887.id='a887-crystal-style';a887.textContent='#v57TalentGen .a885-node svg.a887-crystal{width:72px;height:72px;max-width:100%;filter:none!important;color:#65758a}#v57TalentGen .a885-node svg.a887-crystal.lit,#v57TalentGen .a885-hero svg.a887-crystal.lit{color:var(--a885-accent)}#v57TalentGen .a885-node svg.a887-crystal.selected:not(.lit){color:#91a5bc}#v57TalentGen .a885-node svg.a887-crystal.selected{filter:drop-shadow(0 0 3px var(--a885-accent))!important}#v57TalentGen .a885-gem svg.a887-crystal{width:90%;filter:none!important;color:#8596ad}#v57TalentGen .a887-halo{opacity:.65}#v57TalentGen .a887-orbit{transform-origin:60px 60px}#v57TalentGen .a887-crystal.lit .a887-halo{animation:a887Pulse 4s ease-in-out infinite}#v57TalentGen .a887-crystal.lit .a887-flow{stroke-dasharray:9 42;animation:a887Flow 4s linear infinite}#v57TalentGen .a887-crystal.lit .a887-particles{animation:a887Pulse 3.5s ease-in-out infinite}#v57TalentGen .a887-crystal.selected .a887-orbit{animation:a887Orbit 28s linear infinite}#v57TalentGen .a887-crystal.selected .a887-body{animation:a887Float 4s ease-in-out infinite}@keyframes a887Pulse{0%,100%{opacity:.4}50%{opacity:.95}}@keyframes a887Flow{to{stroke-dashoffset:-51}}@keyframes a887Orbit{to{transform:rotate(360deg)}}@keyframes a887Float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}#v57TalentGen .a885-shell.a887-static .a887-crystal *{animation:none!important}@media(prefers-reduced-motion:reduce){#v57TalentGen .a887-crystal *{animation:none!important}}';a887.textContent+="#v57TalentGen .a885-shell svg.a887-crystal.lit{filter:drop-shadow(0 0 3px #ffffff) drop-shadow(0 0 7px var(--a885-accent))!important}#v57TalentGen .a885-shell svg.a887-crystal:not(.lit) .a887-body{filter:brightness(.62) saturate(.55)}#v57TalentGen .a885-shell svg.a887-crystal.lit .a887-halo{animation:a888Pulse 4s ease-in-out infinite;opacity:.95}#v57TalentGen .a885-node.active .a888-state{color:#fff!important;text-shadow:0 0 5px var(--a885-accent),0 1px 3px #08172a;font-weight:700}#v57TalentGen .a885-node:not(.active) .a888-state{color:#c0c9d5!important}#v57TalentGen .a885-node.active strong{color:#fff!important}@keyframes a888Pulse{0%,100%{opacity:.78}50%{opacity:1}}";a887.textContent+="#v57TalentGen .a885-shell svg.a887-crystal,#v57TalentGen .a885-shell svg.a887-crystal.lit,#v57TalentGen .a885-shell svg.a887-crystal.selected{filter:none!important}#v57TalentGen .a887-halo,#v57TalentGen .a887-orbit{display:none!important;animation:none!important}#v57TalentGen .a885-gem{background:radial-gradient(#f4f8fc,#e3edf7 65%,#f4faff 66%);box-shadow:inset 0 0 0 6px #fff8}#v57TalentGen .a885-node[aria-pressed=true] strong{color:var(--a885-accent)!important}";if(!document.getElementById(a887.id))document.head.append(a887);
 const a885=document.createElement('style');a885.id='a885-talent-style';a885.textContent='#v57TalentGen .a885-shell{display:grid;gap:10px;min-width:0;--a885-accent:#a7d9fa}#v57TalentGen .a885-stage{position:relative;min-height:350px;isolation:isolate;overflow:hidden;border-radius:14px;border:1px solid #9cb9d4;background:radial-gradient(ellipse at 50% 60%,#96b9d3,#284b70 55%,#101e36)}#v57TalentGen .a885-art{position:absolute;inset:38px 0 22px;z-index:-1;display:grid;place-items:center}#v57TalentGen .a885-art img{width:100%;height:100%;max-height:100%;object-fit:contain;object-position:center 24%;filter:drop-shadow(0 0 12px #10223c88)}#v57TalentGen .a885-orbit{position:absolute;z-index:-1;inset:18% 13%;border:1px solid #bddcfa44;border-radius:50%;box-shadow:0 0 0 14px #b5d5ff0d,0 0 0 28px #b5d5ff0a;pointer-events:none}#v57TalentGen .a885-head{padding:12px;color:#fff;text-shadow:0 1px 5px #000;display:grid;gap:2px;background:linear-gradient(#142943dd,transparent)}#v57TalentGen .a885-head strong{font-size:18px}#v57TalentGen .a885-head small{font-size:10px;color:#e2efff}#v57TalentGen .a885-nodes{display:grid;grid-template-columns:minmax(0,36%) minmax(0,36%);justify-content:space-between;align-content:space-between;gap:28px 0;min-height:235px;padding:12px 5px}#v57TalentGen .a885-node{display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0;min-height:88px;padding:4px!important;background:transparent!important;background-image:none!important;color:#e4f2ff!important;border:1px solid transparent!important;border-radius:10px!important;box-shadow:none!important;text-shadow:0 1px 3px #07172b,0 0 5px #07172b,0 2px 6px #07172b}#v57TalentGen .a885-node[aria-pressed=true]{border-color:transparent!important;background:transparent!important;box-shadow:none!important}#v57TalentGen .a885-node[aria-pressed=true] svg{filter:drop-shadow(0 0 5px var(--a885-accent)) drop-shadow(0 0 9px var(--a885-accent))}#v57TalentGen .a885-node[aria-pressed=true] strong{color:var(--a885-accent)!important}#v57TalentGen .a885-node::before,#v57TalentGen .a885-node::after{content:none!important;display:none!important}#v57TalentGen .a885-node:focus-visible{outline:2px dashed var(--a885-accent);outline-offset:2px}#v57TalentGen .a885-node svg{width:61px;height:61px;max-width:100%;color:#455570;flex:none;filter:drop-shadow(0 2px 3px #102039)}#v57TalentGen .a885-node.active svg{color:var(--a885-accent);filter:drop-shadow(0 0 5px #c7eaff)}#v57TalentGen .a885-node.active[aria-pressed=true] svg{filter:drop-shadow(0 0 6px var(--a885-accent)) drop-shadow(0 0 10px var(--a885-accent))}#v57TalentGen .a885-node span{display:grid;gap:1px;min-width:0}#v57TalentGen .a885-node small{font-size:10px;color:#c0d9ee}#v57TalentGen .a885-node strong{font-size:12px;line-height:1.35;overflow-wrap:anywhere}#v57TalentGen .a885-meter{padding:9px 12px;color:#fff;background:#122840cc;display:flex;align-items:center;gap:12px}#v57TalentGen .a885-track{display:flex;gap:4px;flex:1}#v57TalentGen .a885-track i{flex:1;height:4px;background:#70849a;border-radius:4px}#v57TalentGen .a885-track i.active{background:var(--a885-accent)}#v57TalentGen .a885-detail{padding:12px;border-radius:14px;border:1px solid #b6cee4;background:linear-gradient(145deg,#f9fcff,#e8f2fc);color:#254968;min-width:0}#v57TalentGen .a885-detailhead{text-align:center;display:grid;gap:4px}#v57TalentGen .a885-detailhead strong{font-size:22px;overflow-wrap:anywhere}#v57TalentGen .a885-detailhead small{font-size:10px;letter-spacing:.12em;color:#527b9e}#v57TalentGen .a885-hero{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;align-items:center;gap:4px;margin:8px 0}#v57TalentGen .a885-hero button{min-height:44px;font-size:26px;padding:0!important}#v57TalentGen .a885-gem{width:130px;max-width:100%;aspect-ratio:1;margin:auto;display:grid;place-items:center;border:1px solid #b4cde8;border-radius:50%;background:radial-gradient(#e6f6ff,#c5d9ef 65%,#f4faff 66%);box-shadow:inset 0 0 0 6px #fff8}#v57TalentGen .a885-gem svg{width:72%;color:#869bb6}#v57TalentGen .a885-hero.active svg{color:var(--a885-accent);filter:drop-shadow(0 0 7px #87b4df)}#v57TalentGen .a885-effect{padding:12px;border:1px solid #c2d8ed;border-radius:9px;background:#fff}#v57TalentGen .a885-effect small{color:#527b9e;font-weight:700}#v57TalentGen .a885-effect p{line-height:1.7;overflow-wrap:anywhere;margin:8px 0 0}#v57TalentGen .a885-effect b{color:#147e92}#v57TalentGen .a885-activate{width:100%;min-height:44px;margin:10px 0;background:#3c6c9e!important;color:#fff!important;border-radius:8px!important}#v57TalentGen .a885-activate.active{background:#246e7c!important}#v57TalentGen .a885-detail details{padding:8px;border:1px solid #c2d8ed;border-radius:8px;margin:7px 0}#v57TalentGen .a885-detail summary{min-height:35px;cursor:pointer}#v57TalentGen .a885-detail label{display:grid;gap:5px;margin:8px 0}#v57TalentGen .a885-detail textarea,#v57TalentGen .a885-detail input{width:100%;min-width:0;box-sizing:border-box}#v57TalentGen .a885-detail textarea{min-height:90px}@media(min-width:650px) and (orientation:landscape){#v57TalentGen .a885-shell{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);align-items:start}#v57TalentGen .a885-stage{min-height:390px}#v57TalentGen .a885-nodes{min-height:275px}}@media(max-width:340px){#v57TalentGen .a885-hero{grid-template-columns:38px minmax(0,1fr) 38px}#v57TalentGen .a885-node strong{font-size:11px}}';if(!document.getElementById(a885.id))document.head.append(a885);
 const talentStyle=document.createElement('style');talentStyle.id='a884-style';talentStyle.textContent='.a884-shell{display:grid;gap:10px;min-width:0}.a884-stage{position:relative;min-height:310px;overflow:hidden;border-radius:14px;background:radial-gradient(ellipse at center,#a9d5ef,#183854);isolation:isolate}.a884-stage>img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:-1}.a884-name{display:block;text-align:center;color:white;padding:10px;text-shadow:0 1px 5px #10263e}.a884-nodes{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-content:space-between;min-height:260px;padding:12px}.a884-node{display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0;min-height:95px;background:#112c48bb!important;color:white!important;border:1px solid #9ebfdf!important;border-radius:12px!important;overflow-wrap:anywhere}.a884-node[aria-pressed=true]{border:2px solid #77e1e8!important}.a884-crystal,.a884-large{display:grid;place-items:center;background:linear-gradient(135deg,#f5fbff,#79b8e5 45%,#476b9d 46%,#c7e7ff);clip-path:polygon(50% 0,68% 25%,100% 28%,84% 53%,92% 84%,62% 82%,50% 100%,30% 79%,5% 82%,16% 50%,0 26%,32% 25%);color:#fff;text-shadow:0 1px 5px #5278ad}.a884-crystal{width:48px;height:48px;font-size:32px;opacity:.55}.a884-node.active .a884-crystal{opacity:1}.a884-large{width:100px;height:100px;font-size:66px;margin:10px auto}.a884-detail{background:#f0f7ff;border:1px solid #b0cce5;border-radius:12px;padding:14px;min-width:0;color:#254968}.a884-detail h4{text-align:center}.a884-detail p{overflow-wrap:anywhere;line-height:1.6}.a884-detail label{display:flex;gap:8px;align-items:center;margin:10px 0}.a884-detail input[type=checkbox]{appearance:auto!important;width:18px!important;height:18px!important;position:static!important;opacity:1!important}.a884-detail details label{display:grid}.a884-detail textarea{width:100%;min-height:85px}.a884-detail button{min-height:44px}@media(min-width:850px){.a884-shell{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)}.a884-stage{min-height:420px}.a884-nodes{min-height:370px}}';if(!document.getElementById('a884-style'))document.head.append(talentStyle);

 if(!document.getElementById('v59-skill-art')){const style=document.createElement('style');style.id='v59-skill-art';style.textContent="#v57SkillGen .v59-shell{display:grid;gap:12px;min-width:0}#v57SkillGen .v59-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}#v57SkillGen .v59-tab{min-width:0;min-height:78px;padding:7px 4px!important;border:1px solid #a9c6dd!important;border-radius:9px!important;background:#eff7fc!important;color:#244967!important;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;box-shadow:none!important}#v57SkillGen .v59-tab[aria-selected=true]{background:#dceefa!important;border:2px solid #348ab4!important;box-shadow:0 0 0 2px #b5e2ef!important}#v57SkillGen .v59-symbol{font-size:25px;line-height:1.2;color:#3587a8}#v57SkillGen .v59-tab strong{font-size:12px;white-space:nowrap}#v57SkillGen .v59-tab small{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;color:#466784}#v57SkillGen .v59-card{min-width:0;background:#f6fbff;color:#234765;border:1px solid #afcade;border-radius:12px;overflow:hidden;padding:12px;display:grid;gap:12px}#v57SkillGen .v59-card[hidden]{display:none!important}#v57SkillGen .v59-head{display:flex;align-items:center;gap:12px;background:linear-gradient(110deg,#e0f1fa,#fff);padding:12px;border-radius:8px}#v57SkillGen .v59-headicon{display:grid;place-items:center;flex:0 0 50px;height:50px;background:#468caf;color:#fff;border-radius:8px;font-size:28px}#v57SkillGen .v59-name{font-size:20px;font-weight:800;overflow-wrap:anywhere}#v57SkillGen .v59-type{font-size:12px;color:#365e82;letter-spacing:1px}#v57SkillGen .v59-detail{border:1px solid #c9dce9;background:#fff;border-radius:8px;padding:12px;overflow-wrap:anywhere}#v57SkillGen .v59-bar{background:linear-gradient(100deg,#168da8,#38b4c4);color:#fff!important;font-size:15px!important;margin:0 0 10px!important;padding:6px 10px;border-radius:3px}#v57SkillGen .v59-line{line-height:1.65;margin:7px 0}#v57SkillGen .v59-number{color:#a64e14;font-weight:800}#v57SkillGen .v59-line small{display:block;font-size:11px;color:#526e83}#v57SkillGen .v59-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px}#v57SkillGen .v59-stat{background:#e5f1fa;border-radius:8px;padding:10px;display:grid;gap:4px}#v57SkillGen .v59-stat strong{font-size:22px;color:#234c75}#v57SkillGen .v59-stat small{color:#426584}#v57SkillGen .v59-edit{padding:9px;border:1px solid #c9dce9;border-radius:8px}#v57SkillGen .v59-edit summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:700}#v57SkillGen .v59-edit label{display:block;margin:8px 0}#v57SkillGen .v59-edit input{min-height:44px}#v57SkillGen .v59-actions{display:flex;flex-wrap:wrap;gap:8px}#v57SkillGen .v59-actions button{flex:1 1 130px;min-height:44px}#v57SkillGen .v59-empty{padding:18px;color:#456782;background:#eff7fc;border-radius:8px}#v57SkillGen .v59-note{font-size:12px;color:#526e83;line-height:1.6}@media(min-width:850px){#v57SkillGen .v59-shell{grid-template-columns:160px minmax(0,1fr);align-items:start}#v57SkillGen .v59-tabs{grid-template-columns:1fr}#v57SkillGen .v59-tab{flex-direction:row;justify-content:flex-start;padding:10px!important;min-height:65px}#v57SkillGen .v59-tab small{display:none}}";document.head.append(style);}
 if(!document.getElementById('v60-skill-art')){const style=document.createElement('style');style.id='v60-skill-art';style.textContent="#v57SkillGen .v59-shell{container-type:inline-size;display:block}#v57SkillGen .v60-stage{display:grid;gap:12px;min-width:0;grid-template-areas:'portrait' 'tabs' 'detail'}#v57SkillGen .v60-portrait{grid-area:portrait;position:relative;isolation:isolate;overflow:hidden;min-height:168px;border:1px solid #9cbad5;border-radius:14px;background:radial-gradient(ellipse at 65% 35%,#fff 0,#dbeaf8 48%,#afcbe6 100%);color:#24496e;display:flex;align-items:flex-end;padding:16px}#v57SkillGen .v60-portrait:before{content:'';position:absolute;inset:10px;border:1px solid #fff9;border-radius:9px;pointer-events:none;z-index:2}#v57SkillGen .v60-portrait:after{content:'';position:absolute;inset:0;background:repeating-linear-gradient(125deg,transparent 0 37px,#ffffff25 38px 39px,transparent 40px 72px);z-index:-1}#v57SkillGen .v60-orbit{position:absolute;width:170px;height:170px;right:8%;top:8px;border:1px solid #c6aa72;border-radius:50%;box-shadow:0 0 0 8px #ffffff55,0 0 0 20px #ffffff30;z-index:-1}#v57SkillGen .v60-portrait img{position:absolute;right:0;top:0;width:64%;height:100%;object-fit:contain;object-position:center top;z-index:-1}#v57SkillGen .v60-identity{max-width:65%;z-index:3;padding:10px 14px;background:linear-gradient(100deg,#f6fbffed,#eaf4f9ba);border-left:3px solid #c2a26a;overflow-wrap:anywhere}#v57SkillGen .v60-identity strong{display:block;font-size:22px;line-height:1.35;color:#24496e}#v57SkillGen .v60-identity small{display:block;font-size:11px;letter-spacing:1px;color:#466b90}#v57SkillGen .v59-tabs{grid-area:tabs;grid-template-columns:repeat(4,minmax(0,1fr))}#v57SkillGen .v60-content{grid-area:detail;min-width:0}#v57SkillGen .v59-tab{flex-direction:column;min-height:94px;padding:6px 2px!important;justify-content:center;position:relative}#v57SkillGen .v59-tab small{display:block}#v57SkillGen .v59-tab[aria-selected=true]:after{content:'';position:absolute;bottom:0;width:45%;height:3px;background:#318eb7;border-radius:4px}#v57SkillGen .v60-icon{display:block;width:44px;height:44px;border-radius:9px;overflow:hidden;flex-shrink:0}#v57SkillGen .v60-icon svg{display:block;width:100%;height:100%}#v57SkillGen .v59-headicon{padding:0;background:none;width:58px;height:58px;flex-basis:58px}#v57SkillGen .v59-headicon .v60-icon{width:58px;height:58px}#v57SkillGen .v59-card{border-radius:14px;border:1px solid #aac5df;box-shadow:0 4px 14px #24486a13}#v57SkillGen .v59-head{border-left:3px solid #7cafd0}#v57SkillGen .v59-detail{padding:14px;border-color:#c7dbea}#v57SkillGen .v59-bar{letter-spacing:1px;background:linear-gradient(100deg,#197f9d,#3baac0);clip-path:polygon(0 0,100% 0,97% 100%,0 100%)}#v57SkillGen .v59-detail p{line-height:1.8;overflow-wrap:anywhere}#v57SkillGen .v59-line{border-left:2px solid #d6e6f2;padding-left:9px}#v57SkillGen .v59-stat{border:1px solid #c3d9eb;background:linear-gradient(135deg,#f2f8ff,#dcecf8)}#v57SkillGen .v59-actions button{border-radius:8px;min-height:44px}#v57SkillGen .v59-actions button:nth-child(2){background:#315e8a;color:#fff}#v57SkillGen .v59-tab:focus-visible{outline:3px solid #b58b48;outline-offset:2px}@container(min-width:720px){#v57SkillGen .v60-stage{grid-template-columns:110px minmax(160px,.8fr) minmax(260px,1.4fr);grid-template-areas:'tabs portrait detail';align-items:start}#v57SkillGen .v59-tabs{grid-template-columns:1fr}#v57SkillGen .v60-portrait{min-height:435px;height:100%}#v57SkillGen .v60-portrait img{width:100%;height:85%;object-position:center center}#v57SkillGen .v60-identity{max-width:100%;width:100%}#v57SkillGen .v60-orbit{right:10%;top:15%}}@media(prefers-reduced-motion:reduce){#v57SkillGen *{animation:none!important;transition:none!important}}";document.head.append(style);}
 if(!document.getElementById('v601-art')){const style=document.createElement('style');style.id='v601-art';style.textContent='#v57SkillGen .v60-icon img{width:100%;height:100%;object-fit:cover;display:block}#v57SkillGen .v601-ultimate{box-shadow:0 0 0 1px #d9bb80,0 0 9px #d8b56e66}#v57SkillGen .v59-tab[aria-selected=true] .v60-icon{box-shadow:0 0 0 2px #bcecff,0 0 12px #49b7d988}#v57SkillGen .v601-actions{display:flex;flex-wrap:wrap;gap:6px}#v57SkillGen .v601-actions button{min-height:44px;flex:1 1 100px;font-size:12px}';document.head.append(style);}
 if(!document.getElementById('v602-art')){const style=document.createElement('style');style.id='v602-art';style.textContent="#v57SkillGen .v602-meta{display:flex;gap:6px;flex-wrap:wrap;margin-top:5px}#v57SkillGen .v602-tag{display:inline-flex;align-items:center;gap:5px;border:1px solid #c4d5e8;border-radius:5px;padding:3px 7px;font-size:11px;color:#3d5a80;background:#f1f7fd}#v57SkillGen .v602-tag .v60-icon{width:20px;height:20px;border-radius:4px}#v57SkillGen .v602-effect{border:1px solid #d2e2ee;border-radius:8px;padding:10px;margin:8px 0;background:#f7fbff}#v57SkillGen .v602-effect strong{color:#355c82}#v57SkillGen .v602-effect p{margin:5px 0;line-height:1.7}#v57SkillGen .v602-rate{color:#a64e14;font-weight:800;font-variant-numeric:tabular-nums}#v57SkillGen .v602-time{color:#315d99;font-weight:700}#v57SkillGen .v602-count{color:#65508d;font-weight:700}#v57SkillGen .v602-total{display:grid;gap:5px;padding:10px;border-top:1px solid #b9d3e5;background:#edf5fb;border-radius:7px;color:#355c82}#v57SkillGen .v602-total strong{color:#a64e14;font-size:20px}#v57SkillGen .v602-special{padding:10px;border:1px solid #d7cdea;border-radius:8px;background:#f9f6ff;color:#594a7a}#v57SkillGen .v602-special h4{margin:0 0 8px;color:#594a7a}#v57SkillGen .v602-keywords{display:flex;flex-wrap:wrap;gap:6px}#v57SkillGen .v602-keywords button{min-height:44px;padding:6px 10px;background:#ebe5f7!important;color:#514174!important;border:1px solid #c7b8df!important;box-shadow:none!important}#v57SkillGen .v602-explain{font-size:13px;line-height:1.6;margin:8px 0 0}#v57SkillGen .v602-caption{font-size:11px;color:#506b83}#v57SkillGen .v602-phase{display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;align-items:baseline}";document.head.append(style);}
 if(!document.getElementById('v603-art')){const style=document.createElement('style');style.id='v603-art';style.textContent="#v57SkillGen .v603-growth{border:1px solid #c0d7e9;border-radius:10px;padding:12px;background:#f4f9ff;color:#294e73}#v57SkillGen .v603-growth h4{margin:0 0 8px;color:#294e73}#v57SkillGen .v603-levels{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}#v57SkillGen .v603-levels button{min-height:44px;padding:3px!important;font-size:11px;background:#e5f0fa!important;color:#31597c!important;border:1px solid #bbd3e7!important}#v57SkillGen .v603-levels button[aria-pressed=true]{background:#315f8b!important;color:white!important}#v57SkillGen .v603-metric{display:grid;gap:4px;margin-top:10px}#v57SkillGen .v603-pair{display:flex;align-items:center;justify-content:space-between;gap:8px;font-variant-numeric:tabular-nums}#v57SkillGen .v603-pair strong{color:#a64e14;font-size:17px}#v57SkillGen .v603-bars{display:flex;align-items:end;gap:4px;height:66px;border-bottom:1px solid #acc6df}#v57SkillGen .v603-bars span{flex:1;background:#91b9df;border-radius:3px 3px 0 0;min-height:2px}#v57SkillGen .v603-bars span.active{background:#b78b49}#v57SkillGen .v603-note{font-size:12px;color:#476782;line-height:1.6}";document.head.append(style);}
 if(!document.getElementById('v604-art')){const style=document.createElement('style');style.id='v604-art';style.textContent="#v57SkillGen .v604-panel{margin-top:14px;border:1px solid #adcbe4;border-radius:13px;background:#f3f9ff;color:#294e73;padding:12px;display:grid;gap:10px}#v57SkillGen .v604-panel h4{margin:0;color:#294e73}#v57SkillGen .v604-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#v57SkillGen .v604-node{display:grid;gap:5px;background:#fff;border:1px solid #c3d7e8;border-radius:8px;padding:9px;min-width:0}#v57SkillGen .v604-node button{min-height:44px;background:#e5f0fa!important;color:#31597c!important;border:1px solid #bbd3e7!important;overflow-wrap:anywhere}#v57SkillGen .v604-node small{font-size:11px;color:#476782;overflow-wrap:anywhere}#v57SkillGen .v604-core{background:#eae5f7;color:#514174;border:1px solid #c7b8df;border-radius:8px;padding:10px;display:grid;gap:5px}#v57SkillGen .v604-core input[type=range]{width:100%;min-height:44px}#v57SkillGen .v604-core label{display:block}#v57SkillGen .v604-result{font-size:12px;line-height:1.6}#v57SkillGen .v604-flow{border-left:3px solid #8f79bb;padding-left:9px;line-height:1.7;font-size:13px}#v57SkillGen .v604-node button:focus-visible{outline:2px solid #b78b49}#v57SkillGen .v604-note{font-size:12px;line-height:1.6;color:#476782;margin:0}";document.head.append(style);}
 if(!document.getElementById('v605-art')){const style=document.createElement('style');style.id='v605-art';style.textContent="#v57SkillGen .v605-tools{display:grid;gap:8px;border:1px solid #c4d8e9;border-radius:9px;padding:10px;background:#f4f9ff;color:#294e73}#v57SkillGen .v605-tools h4{margin:0;color:#294e73}#v57SkillGen .v605-tools input,#v57SkillGen .v605-tools select{width:100%;min-height:44px;box-sizing:border-box}#v57SkillGen .v605-tools button{min-height:44px;flex:1 1 100px;font-size:12px}#v57SkillGen .v605-actions{display:flex;flex-wrap:wrap;gap:6px}#v57SkillGen .v605-compare{display:grid;gap:8px}#v57SkillGen .v605-compare article{min-width:0;border:1px solid #c8d9e8;border-radius:7px;padding:9px;background:#fff;overflow-wrap:anywhere;color:#36597c;white-space:pre-wrap}#v57SkillGen .v605-compare strong{display:block;color:#355c82}#v57SkillGen .v605-locked{color:#82652d;background:#fff4d9;padding:4px 8px;border-radius:5px;font-size:12px}#v57SkillGen .v605-note{font-size:12px;color:#476782;line-height:1.6;margin:0}@media(min-width:850px){#v57SkillGen .v605-compare{grid-template-columns:1fr 1fr}}";document.head.append(style);}
 const companion=c.characterType==='companion';
 const dataFor=p=>companion?p.companionProfile472?.numericDesign840:p.combat?.numericDesign;
 const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
 const signature=p=>{const m=modelFor(p);return JSON.stringify([p.characterType,m.skills,m.combat?.talents,m.combat?.numericDesign?.stats,m.race,m.role,m.combat?.meta,m.personality,m.story,m.details,m.weaponName,m.weaponAbility,m.weaponEffect,m.weaponDescription,m.talentEffect,m.talentFree,m.element,p.element])};
 for(const [kind,id,title,generate] of [['skills','v57SkillGen','技能数值生成',skillSuggestions],['talents','v57TalentGen','四天赋数值生成',talentSuggestions]]){
  const section=make('section');section.id=id;section.className='v830-personal';
  section.append(make('h4','✧ '+(companion&&kind==='skills'?'伴生器技能数值生成':title)),make('p','按当前档案生成独立建议。暂定系数不是正式规则；仅保存建议，不覆盖原技能、天赋或激活状态。'));
  if(kind==='skills')artPackControls878(section);
  const button=make('button',kind==='talents'?'生成四个专属天赋':'分析并生成建议'),redesign=make('button','原创四技能重构'),save=make('button','确认保存数值建议'),report=make('div'),status=make('p');button.type=save.type='button';save.disabled=true;status.setAttribute('role','status');
  const actions=make('div');actions.className=kind==='skills'?'numactions v59-actions':'numactions';actions.append(button);if(kind==='skills'){redesign.type='button';actions.append(redesign)}actions.append(save);section.append(actions,status,report);host.querySelector('.numlab').append(section);
  let pending=null,stamp='',displayedSkills=null,displayStamp='';
  function markDirtySkills(){if(kind!=='skills'||root.__aiyerReadOnlyRecovery)return;if(!pending&&displayedSkills){pending=displayedSkills;stamp=displayStamp}save.disabled=!pending;}
  let selected=0;
  function renderSkills(rows,preview=false){
   displayedSkills=preview?null:rows;displayStamp=signature(c);
   report.replaceChildren();const shell=make('div');shell.className='v59-shell';const tabs=make('div');tabs.className='v59-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','技能类型');const content=make('div');content.className='v60-content';const stage=make('div');stage.className='v60-stage';const model=modelFor(c),element=plain(model.element||c.element),portrait=make('div');portrait.className='v60-portrait';const orbit=make('div');orbit.className='v60-orbit';portrait.append(orbit);const url=companion?(c.companionProfile472?.portrait||c.companionProfile472?.image||c.companionProfile472?.avatar||c.portrait||''):(c.portrait||'');if(typeof url==='string'&&(/^(data:image\/(png|jpeg|jpg|webp|gif);base64,|blob:|https:\/\/)/i.test(url))){const img=make('img');img.alt='当前人物立绘';img.src=url;img.onerror=()=>img.remove();portrait.append(img)}const identity=make('div');identity.className='v60-identity';identity.append(make('small','ASTRAL ARCHIVE · 星界战技'),make('strong',plain(model.name)||'未命名角色'),make('small',[element,plain(model.combat?.meta?.position||model.role)].filter(Boolean).join(' · ')||'角色能力设计'));portrait.append(identity);stage.append(tabs,portrait,content);shell.append(stage);report.append(shell);
   const icons=['✦','✧','❖','✷'],buttons=[],cards=[];let refreshLink=()=>{};
   function choose(i){selected=i;buttons.forEach((b,j)=>{b.setAttribute('aria-selected',String(i===j));b.tabIndex=i===j?0:-1;cards[j].hidden=i!==j});}tabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)||!buttons.length)return;e.preventDefault();const i=e.key==='Home'?0:e.key==='End'?buttons.length-1:(selected+(['ArrowRight','ArrowDown'].includes(e.key)?1:-1)+buttons.length)%buttons.length;choose(i);buttons[i].focus()});
   function highlight(p,t){for(const part of String(t).split(/(\d+(?:\.\d+)?\s*%|\d+(?:\.\d+)?\s*(?:回合|米|次|发|人|点))/g)){const node=make('span',part);if(/^\d/.test(part))node.className=/%/.test(part)?'v602-rate':/回合/.test(part)?'v602-time':'v602-count';p.append(node)}}
   rows.forEach((row,i)=>{
    const type=skillType(i)||row.type||'技能',button=make('button');button.type='button';button.className='v59-tab';button.setAttribute('role','tab');button.id='v59-tab-'+i;button.setAttribute('aria-controls','v59-card-'+i);let symbol=skillArt600(i,element,row,model,dataFor(c)?.skillIcons601?.[i]);button.append(symbol,make('strong',type),make('small',row.name||'未设置'));tabs.append(button);buttons.push(button);
    const card=make('article');card.className='v59-card';card.id='v59-card-'+i;card.setAttribute('role','tabpanel');card.setAttribute('aria-labelledby',button.id);content.append(card);cards.push(card);button.onclick=()=>choose(i);
    const head=make('div');head.className='v59-head';const pic=make('span');pic.className='v59-headicon';pic.append(skillArt600(i,element,row,model,dataFor(c)?.skillIcons601?.[i]));const title=make('div'),name=make('div',row.name||'未设置'),tag=make('div',type);name.className='v59-name';tag.className='v59-type';title.append(tag,name);const meta=make('div');meta.className='v602-meta';const actualElement=row.damageElement||element;if(actualElement){const el=make('span',actualElement+'属性');el.className='v602-tag';el.prepend(skillArt600(i,actualElement));meta.append(el)}for(const value of [...new Set(row.mechanisms||[])].slice(0,4)){const chip=make('span',value);chip.className='v602-tag';meta.append(chip)}title.append(meta);head.append(pic,title);card.append(head);
    const artActions=make('div');artActions.className='v601-actions';const upload=make('button','更换技能图标'),reset=make('button','恢复自动图标'),picker=make('input');upload.type=reset.type='button';picker.type='file';picker.accept='image/png,image/jpeg,image/webp';picker.hidden=true;artActions.append(upload,reset,picker);card.append(artActions);
    function saveIcon(value){
      if(root.aiyerProfileBridge?.getCurrent?.()!==c||root.__aiyerReadOnlyRecovery){status.textContent='当前档案已切换或只读，未保存图标。';return}
      if(companion){c.companionProfile472??={};c.companionProfile472.numericDesign840??={}}else{c.combat??={};c.combat.numericDesign??={}}
      const data=dataFor(c),old=data.skillIcons601,next={...old};if(value)next[i]=value;else delete next[i];data.skillIcons601=next;
      try{if(root.aiyerProfileBridge.flushSave()!==true)throw Error('保存未确认')}catch(err){if(old===undefined)delete data.skillIcons601;else data.skillIcons601=old;status.textContent='图标保存失败，已恢复原设置。';return}
      const replacement=skillArt600(i,element,row,model,value);symbol.replaceWith(replacement);symbol=replacement;pic.replaceChildren(skillArt600(i,element,row,model,value));status.textContent=value?'专属技能图标已保存。':'已恢复自动图标。';
    }
    upload.onclick=()=>picker.click();reset.onclick=()=>saveIcon(null);picker.onchange=async()=>{const file=picker.files?.[0];picker.value='';if(!file)return;try{const value=await iconUpload601(file);saveIcon(value)}catch(err){status.textContent=err.message}};

    const detail=make('div');detail.className='v59-detail';const bar=make('h4','能力详情');bar.className='v59-bar';detail.append(bar);const original=make('p');original.style.whiteSpace='pre-wrap';highlight(original,row.originalText||'尚未填写技能描述。');detail.append(original);const list=make('div');detail.append(list);const aggregate=make('div');aggregate.className='v602-total';aggregate.hidden=true;detail.append(aggregate);card.append(detail);
    const keys=mechanismKeys602(row);if(keys.length){const special=make('div');special.className='v602-special';special.append(make('h4','特殊机制 · 关键词'));const group=make('div');group.className='v602-keywords';const explanation=make('p','点击关键词查看定义；具体机制以本技能描述为准。');explanation.className='v602-explain';explanation.setAttribute('role','status');for(const key of keys){const b=make('button',key+' ⓘ');b.type='button';b.onclick=()=>{explanation.textContent=key+'：'+keyword602[key]};group.append(b)}special.append(group,explanation);card.append(special)}

    const stats=make('div');stats.className='v59-stats';const cv=make('strong'),iv=make('strong');for(const [label,value] of [['魔力消耗 · 点',cv],['冷却 · 回合',iv]]){const box=make('div');box.className='v59-stat';box.append(make('small',label),value);stats.append(box)}card.append(stats);
    let refreshGrowth=()=>{};
    function refresh(){
     const shown=growth603(row,row.level603||1);list.replaceChildren();row.details=detailLines(row);const shownDetails=detailLines(shown),phases=shown.phases||[];
     for(const [index,l] of shownDetails.entries()){
      const block=make('div');block.className='v602-effect';const p=make('p');p.append(make('strong',l.label+'：'));highlight(p,l.text);block.append(p);
      const phase=phases[index];if(phase&&Number.isFinite(phase.percent)&&Number.isInteger(phase.hits)&&phase.hits>0){const sub=make('div');sub.className='v602-phase';sub.append(make('small','段内全部命中'),make('strong',statNames[phase.stat]+' '+round(phase.percent*phase.hits)+'%'));block.append(sub)}
      if(l.source){const note=make('small',l.source);note.className='v602-caption';block.append(note)}list.append(block)
     }
     aggregate.replaceChildren();const totals=phaseTotals602(phases);aggregate.hidden=!phases.length||!totals;
     if(phases.length&&totals){aggregate.append(make('span','分段倍率合计 · 假设全部命中同一目标'));for(const [stat,total] of Object.entries(totals))aggregate.append(make('strong',statNames[stat]+' '+total+'%'));const note=make('small','不同属性基准分别统计；不含额外触发、抗性、防御或暴击。');note.className='v602-caption';aggregate.append(note)}
     cv.textContent=Number.isFinite(row.values?.cost)?String(row.values.cost):'—';iv.textContent=Number.isFinite(row.values?.interval)?String(Math.max(0,row.values.interval-1)):'—';refreshGrowth();refreshLink();
    }
    refresh();
    if(preview){const hint=make('p','点击上方生成按钮，获得百分比倍率、整数魔力消耗与完整数值化描述。');hint.className='v59-empty';card.append(hint);return;}
    row.level603=Math.max(1,Math.min(10,Math.trunc(Number(row.level603)||1)));
    const growth=make('section');growth.className='v603-growth';growth.append(make('h4','技能等级 · 成长预览'));const buttonsLv=make('div');buttonsLv.className='v603-levels';const summary=make('div'),levelButtons=[];growth.append(buttonsLv,summary);card.append(growth);
    for(let lv=1;lv<=10;lv++){const b=make('button','Lv.'+lv);b.type='button';b.onclick=()=>{row.level603=lv;markDirtySkills();refresh()};levelButtons.push(b);buttonsLv.append(b)}
    refreshGrowth=()=>{const lv=row.level603,next=Math.min(10,lv+1);levelButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i+1===lv)));summary.replaceChildren();const current=growthMetrics603(row,lv),following=growthMetrics603(row,next);for(const metric of current){const part=make('div');part.className='v603-metric';part.append(make('span',metric.label));const pair=make('div');pair.className='v603-pair';const nm=following.find(m=>m.key===metric.key);pair.append(make('strong','Lv.'+lv+' · '+metric.value+metric.unit),make('span',lv===10?'最高等级':'→ Lv.'+next+' · '+(nm?.value??'—')+metric.unit));part.append(pair);const bars=make('div');bars.className='v603-bars';bars.setAttribute('role','img');bars.setAttribute('aria-label',metric.label+' 十级成长');const points=Array.from({length:10},(_,i)=>growthMetrics603(row,i+1).find(m=>m.key===metric.key)?.value??0),max=Math.max(1,...points);points.forEach((v,i)=>{const b=make('span');b.style.height=Math.max(2,v/max*100)+'%';b.title='Lv.'+(i+1)+'：'+v+metric.unit;if(i+1===lv)b.className='active';bars.append(b)});part.append(bars);summary.append(part)}if(!current.length)summary.append(make('p','此技能暂无可成长的伤害、治疗或护盾倍率；等级仍可独立记录。'));const note=make('p','Lv.1 为原始设计；普通攻击每级 +3.5%、主力技 +5%、衍生技 +4.5%、绝招 +6%（相对 Lv.1 线性成长）。魔力消耗与冷却暂保持不变，特殊触发条件不自动改写。');note.className='v603-note';summary.append(note)};
    refresh();

    const tools=make('details');tools.className='v605-tools';tools.append(make('summary','原创技能编辑 · 命名 / 锁定 / 重构'));
    const lock=make('button',row.locked605?'解除技能锁定':'锁定此技能'),regen=make('button','重新设计此技能'),rename=make('button','应用新名称'),nameLabel=make('label','原创名称（三或四个汉字）'),nameInput=make('input');nameInput.type='text';nameInput.maxLength=4;nameInput.value=row.name||'';nameLabel.append(nameInput);
    const state=make('span',row.locked605?'已锁定 · 批量重构时保留':'未锁定');state.className='v605-locked';
    const controls=make('div');controls.className='v605-actions';for(const b of [rename,lock,regen]){b.type='button';controls.append(b)}tools.append(state,nameLabel,controls);card.append(tools);
    const canEdit=()=>root.aiyerProfileBridge?.getCurrent?.()===c&&!root.__aiyerReadOnlyRecovery&&signature(c)===displayStamp;
    function rerender605(message){markDirtySkills();renderSkills(rows);status.textContent=message}
    lock.onclick=()=>{if(!canEdit()){status.textContent='档案已变化或只读，请重新生成。';return}row.locked605=!row.locked605;rerender605(row.locked605?'技能已锁定；确认保存后永久保留。':'技能已解锁。')};
    rename.onclick=()=>{if(!canEdit()||row.locked605)return;const value=nameInput.value.trim();if(!/^[\u3400-\u9fff]{3,4}$/.test(value)||rows.some((r,j)=>j!==i&&r.name===value)){status.textContent='请输入不重复的三字或四字中文技能名。';return}row.name=value;rerender605('技能名称已修改，请确认保存。')};
    regen.onclick=()=>{if(!canEdit()||row.locked605)return;if(rows.some((r,j)=>j!==i&&r.link604&&r.link604.kit!==(row.link604?.kit||redesignSkills(c)[i]?.link604?.kit))){status.textContent='联动体系不同，无法单独重构，请解除锁定后整体重构。';return}const next=singleSkill605(c,rows,i);if(!next){status.textContent='未找到不重复且兼容的替代方案，可手动命名或整体重构。';return}if(!confirm('仅替换当前技能的原创设计？原人物技能不变。'))return;rows[i]=next;rerender605('当前技能已重构，其余技能保留。')};
    rename.disabled=regen.disabled=nameInput.disabled=!!row.locked605||!!root.__aiyerReadOnlyRecovery;lock.disabled=!!root.__aiyerReadOnlyRecovery;
    const compare=make('details');compare.className='v605-tools';compare.append(make('summary','原始技能与当前方案对照'));const comp=make('div');comp.className='v605-compare';const oldSkills=model.skills||[],sourceSlots=oldSkills.length>=5?[0,1,2,4]:[0,1,2,3],src=oldSkills[sourceSlots[i]]||{};for(const [label,nm,desc] of [['原始档案',plain(src.name),originalText(src)],['当前数值方案',row.name,row.originalText]]){const article=make('article');article.append(make('strong',label+' · '+(nm||'未设置')),make('p',desc||'暂无描述'));comp.append(article)}compare.append(comp,make('p','原始档案只读，当前方案不会覆盖原技能。'));card.append(compare);
    const edit=make('details');edit.className='v59-edit';edit.append(make('summary','Lv.1 基准调整 · 倍率 / 分段 / 消耗'));
    function input(label,value,min,step,apply){const l=make('label',label),e=make('input');e.type='number';e.min=String(min);e.step=step;e.value=value??'';e.addEventListener('input',()=>{const ok=e.value!==''&&e.checkValidity()&&Number.isFinite(e.valueAsNumber);apply(ok?e.valueAsNumber:null);markDirtySkills();refresh()});l.append(e);edit.append(l);}
    for(const [k,f] of Object.entries(row.formula||{}))input((fields[k]||k)+' · '+statNames[f.stat]+'（%）',f.percent,0,'any',v=>{f.percent=v;const val=v===null?null:root.aiyerCombatAdapterV52.formulaValue(f,root.aiyerCombatAdapterV52.resolveStats(modelFor(c),{}));if(val!==null)row.values[k]=round(val);else delete row.values[k]});
    for(const p of row.phases||[]){input(p.label+' 倍率（%）',p.percent,0,'any',v=>p.percent=v);input(p.label+' 次数',p.hits,1,'1',v=>p.hits=v)}
    for(const [k,v] of Object.entries(row.values||{})){if(row.formula?.[k])continue;const integer=['cost','interval','durationTurns','controlTurns','maxTargets','maxProjectiles','supportTurns','minRound'].includes(k);input(fields[k]||k,v,k==='interval'||k==='minRound'?1:0,integer?'1':'any',value=>row.values[k]=value)}
    if(row.locked605||root.__aiyerReadOnlyRecovery){edit.querySelectorAll('input').forEach(e=>e.disabled=true);levelButtons.forEach(b=>b.disabled=true)}if(edit.children.length>1)card.append(edit);
    if(row.design606){const profile=make('details');profile.className='v605-tools';profile.append(make('summary','个性化设计依据 · 人物特征'));for(const f of row.design606.features||[])profile.append(make('p',f.category+'：'+f.key+'（原文线索：'+f.match+'）'));profile.append(make('p','倍率调整 ×'+row.design606.multiplierScale+'；消耗调整 ×'+row.design606.costScale),make('p',(row.design606.notes||[]).join(' ')));card.append(profile)}
    if(row.evidence?.length||row.issues?.length||row.mechanisms?.length){const note=make('details');note.className='v59-edit v59-note';note.append(make('summary','设计依据与待确认机制'));for(const [label,items] of [['识别机制',row.mechanisms],['设计依据',row.evidence],['待确认',row.issues]])if(items?.length)note.append(make('p',label+'：'+items.join('；')));card.append(note)}
   });

   if(!preview&&rows.length){
    const graph=linkage604(rows),panel=make('section');panel.className='v604-panel';panel.append(make('h4','技能联动 · 战斗循环设计'));
    const nodes=make('div');nodes.className='v604-grid';const core=make('div');core.className='v604-core';const result=make('div');result.className='v604-result';result.setAttribute('role','status');const state=make('strong');core.append(state);let stacks=0,summon=false;let slider=null,check=null;const metrics=[];
    if(graph.explicit){const r=graph.items[0].rule;state.textContent=r.resource+' · '+r.scope+' · 上限 '+r.cap+' 层';core.append(make('small','持续时间设计：'+r.duration+' 回合（本预览不推进回合）'));const label=make('label','当前资源层数：0');slider=make('input');slider.type='range';slider.min='0';slider.max=String(r.cap);slider.step='1';slider.value='0';slider.setAttribute('aria-label','当前资源层数');label.append(slider);core.append(label);slider.oninput=()=>{stacks=Number(slider.value);label.firstChild.nodeValue='当前资源层数：'+stacks;refreshLink()};if(r.kit==='summoner'){const l=make('label','幻影已存在 ');check=make('input');check.type='checkbox';l.append(check);core.append(l);check.onchange=()=>{summon=check.checked;refreshLink()}}}else{state.textContent=graph.resources.length?'识别到：'+graph.resources.join('、'):'暂无明确共享资源';core.append(make('small','旧版或原始技能仅展示文本证据，不自动推断资源增减、目标或层数。'))}
    for(const x of graph.items){const row=x.row,box=make('div');box.className='v604-node';const b=make('button',(skillType(x.i)||row.type)+' · '+(row.name||'未设置'));b.type='button';b.onclick=()=>{choose(x.i);cards[x.i]?.scrollIntoView?.({block:'nearest',behavior:'auto'})};const desc=make('small'),metric=make('small');box.append(b,desc,metric);nodes.append(box);metrics.push({x,desc,metric})}
    panel.append(nodes,core,result);report.append(panel);
    refreshLink=()=>{for(const {x,desc,metric} of metrics){const row=x.row,rule=x.rule,a=graph.explicit?linkAction604(rule,stacks,summon):null;desc.textContent=rule?[(rule.gain?'积累 '+rule.gain+' 层':''),(rule.consume==='all'?'消耗全部':rule.consume?'消耗 '+rule.consume+' 层':''),rule.requires?'至少 '+rule.requires+' 层':'',rule.requiresSummon?'需幻影存在':'',rule.when||''].filter(Boolean).join(' · ')||'独立效果':x.keys.join(' · ')||'机制待确认';const m=growthMetrics603(row,row.level603||1);metric.textContent='Lv.'+(row.level603||1)+' · '+(m.map(v=>v.value+v.unit).join(' / ')||'无明确成长倍率')+' · MP '+(row.values?.cost??'—')+' · '+(a?(a.blocked?'条件未满足':a.after+' 层'+(a.bonus?'，附加 '+a.bonus+' 个百分点（'+statNames[rule.bonusStat]+'）':'')):'仅文本识别')}
     result.replaceChildren();const flow=make('div');flow.className='v604-flow';const producers=graph.items.filter(x=>x.rule?.gain),consumers=graph.items.filter(x=>x.rule?.consume),summoners=graph.items.filter(x=>x.rule?.summon);if(graph.explicit&&producers.length&&consumers.length){flow.textContent='设计路径：'+producers.map(x=>x.row.name).join(' / ')+' → '+graph.resources[0]+' → '+consumers.map(x=>x.row.name).join(' / ')+(summoners.length?'；前置召唤：'+summoners.map(x=>x.row.name).join(' / '):'')}else flow.textContent='未确认完整联动路径，请参考技能描述。';result.append(flow);const note=make('p','条件预览假设同一资源持有者且满足文字中的命中、目标和距离等条件；不模拟回合、魔力续航、冷却或伤害结算，不代表实际可释放。附加倍率按原设计固定值展示，不随等级自动放大。');note.className='v604-note';result.append(note)};
    refreshLink();
   }



   if(!preview&&rows.length===4){
    const panel=make('section');panel.className='v604-panel';panel.append(make('h4','四天赋协同 · 魔力续航评估'));
    const talents=make('div');talents.className='v604-grid';const resources=make('div');resources.className='v605-tools';const output=make('div');output.setAttribute('role','status');panel.append(talents,resources,output);report.append(panel);
    for(const t of synergy607(c,rows)){const node=make('div');node.className='v604-node';node.append(make('strong',t.name),make('small',!t.configured?'未填写':t.active?'已激活 · 仅识别':'未激活 · 仅参考'),make('small',t.matches.join('、')||'未识别明确协同'),make('small',t.linked.map(i=>rows.find(r=>r.slot===i)?.name||skillType(i)).join(' / ')||'无明确关联技能'));if(t.text){const d=make('details');d.append(make('summary','原始天赋说明'),make('p',t.text),make('small',t.conditional?'条件效果需人工核实，不自动计入战斗':'属性加成可能已计入基础属性，不重复叠加'));node.append(d)}talents.append(node)}
    const stats=root.aiyerCombatAdapterV52.resolveStats(modelFor(c),{}),label=make('label','每回合固定魔力恢复（设计假设，整数点）'),regen=make('input');regen.type='number';regen.min='0';regen.step='1';regen.value='0';label.append(regen);const capLabel=make('label','最大魔力（缺失时请填写参考值）'),cap=make('input');cap.type='number';cap.min='1';cap.step='1';cap.value=Number.isFinite(stats.mp)&&stats.mp>0?String(Math.floor(stats.mp)):'';capLabel.append(cap);resources.append(capLabel,label,make('p','固定12回合，初始满魔力；优先绝招→主力技→衍生技→普通攻击，每回合最多一技能。仅检查消耗与冷却，不执行印记、天赋、召唤、技能回魔或目标条件。'));
    function update607(){output.replaceChildren();if(cap.value===''||regen.value===''||!cap.checkValidity()||!regen.checkValidity()){output.append(make('p','请填写有效的最大魔力和每回合恢复值。'));return}const a=manaPreview607(rows,{cap:cap.valueAsNumber,regen:regen.valueAsNumber});if(!a){output.append(make('p','技能消耗或冷却资料不完整，无法评估。'));return}const grid=make('div');grid.className='v604-grid';for(const [k,v] of [['总消耗',a.spent+' 点'],['每回合平均消耗',a.average+' 点'],['实际固定恢复',a.recovered+' 点'],['结束魔力',a.remaining+' / '+a.cap],['优先技能魔力受限',a.blockedMana+' 回合'],['无可用技能',a.wait+' 回合']]){const b=make('div');b.className='v604-node';b.append(make('small',k),make('strong',v));grid.append(b)}output.append(grid);const d=make('details');d.className='v605-tools';d.append(make('summary','12回合资源轨迹'));for(const x of a.trace)d.append(make('p','第'+x.turn+'回合 · '+(x.slot===null?'等待':rows[x.slot].name)+' · '+x.before+' → '+x.after+' MP'));output.append(d);const note=make('p','这是资源压力预览，不是完整战斗模拟；未激活天赋及无法验证的触发效果均不自动计入。');note.className='v604-note';output.append(note)}
    cap.oninput=regen.oninput=update607;const prior=refreshLink;refreshLink=()=>{prior();update607()};update607();
   }

   if(!preview&&rows.length===4){
    const panel=make('details');panel.className='v605-tools';panel.append(make('summary','原创技能方案管理（最多12套）'));const label=make('label','新方案名称'),input=make('input');input.type='text';input.maxLength=40;input.placeholder='例如：空间战技方案A';label.append(input);const selectLabel=make('label','已保存方案'),select=make('select');selectLabel.append(select);const buttons=make('div');buttons.className='v605-actions';const store=make('button','保存当前为新方案'),load=make('button','载入为编辑草稿'),del=make('button','删除所选方案');for(const b of [store,load,del]){b.type='button';buttons.append(b)}panel.append(label,selectLabel,buttons,make('p','方案保存四技能数值、等级、锁定及联动。专属图标仍按角色技能槽位共享。'));report.append(panel);
    function getPlans(){return normalizePlans605(dataFor(c)?.skillPlans605)}
    function refreshPlans(){const old=select.value;select.replaceChildren();const blank=make('option','请选择方案');blank.value='';select.append(blank);for(const p of getPlans()){const o=make('option',p.name);o.value=p.id;select.append(o)}select.value=old;load.disabled=del.disabled=!select.value||!!root.__aiyerReadOnlyRecovery}
    function persistPlans(next){if(root.aiyerProfileBridge?.getCurrent?.()!==c||root.__aiyerReadOnlyRecovery||signature(c)!==displayStamp){status.textContent='档案已变化或只读，无法修改方案。';return false}if(companion){c.companionProfile472??={};c.companionProfile472.numericDesign840??={}}else{c.combat??={};c.combat.numericDesign??={}}const data=dataFor(c),old=data.skillPlans605;data.skillPlans605=next;try{if(root.aiyerProfileBridge.flushSave()!==true)throw Error('保存未确认')}catch(e){if(old===undefined)delete data.skillPlans605;else data.skillPlans605=old;status.textContent='方案保存失败，已恢复。';return false}refreshPlans();return true}
    select.onchange=()=>{load.disabled=del.disabled=!select.value||!!root.__aiyerReadOnlyRecovery};
    store.onclick=()=>{const nm=input.value.trim(),all=getPlans();if(!nm||all.some(p=>p.name===nm)||all.length>=12||!validSkills605(rows)){status.textContent='请填写唯一方案名、修正数值并确保方案数未达12套。';return}const id='plan-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);if(persistPlans([...all,{id,name:nm,createdAt:new Date().toISOString(),rows:clone605(rows)}])){select.value=id;select.onchange();input.value='';status.textContent='独立方案已保存。'}};
    load.onclick=()=>{const p=getPlans().find(x=>x.id===select.value);if(!p||root.__aiyerProfileBridge?.getCurrent?.()!==c||root.__aiyerReadOnlyRecovery||signature(c)!==displayStamp)return;if(!confirm('载入此方案会替换当前编辑草稿（包括锁定技能），但不会自动覆盖已保存数值建议。继续？'))return;pending=clone605(p.rows);stamp=signature(c);renderSkills(pending);save.disabled=false;status.textContent='方案已载入草稿，请确认保存数值建议。'};
    del.onclick=()=>{const p=getPlans().find(x=>x.id===select.value);if(p&&confirm('删除方案「'+p.name+'」？不会删除当前技能。')&&persistPlans(getPlans().filter(x=>x.id!==p.id)))status.textContent='方案已删除。'};
    store.disabled=!!root.__aiyerReadOnlyRecovery;refreshPlans();
   }

   if(rows.length)choose(Math.min(selected,rows.length-1));
  }
  function renderTalent884(rows,preview=false){
   report.replaceChildren();const shell=make('div');shell.className='a885-shell';const stage=make('div');stage.className='a885-stage';const model=modelFor(c),url=model.portrait||model.image||model.avatar||c.portrait||'';
   const colors={火:'#f5a37d',水:'#72c9ff',风:'#8ce5cf',雷:'#c4a2ff',冰:'#b9eaff',草:'#b8e58c',地:'#e3bd83',光:'#ffe4a0',暗:'#b4a0ef',空数:'#d0b5ff'};
   shell.style.setProperty('--a885-accent',colors[plain(model.element||c.element)]||'#a7d9fa');
   const artLayer=make('div');artLayer.className='a885-art';stage.append(artLayer);
   if(typeof url==='string'&&/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(url)){const im=make('img');im.src=url;im.alt='当前角色立绘';im.onerror=()=>im.remove();artLayer.append(im)}
   const ring=make('div');ring.className='a885-orbit';stage.append(ring);
   const head=make('div');head.className='a885-head';head.append(make('small','ASTRAL ARCHIVE / TALENTS'),make('strong',plain(model.name)||'未命名角色'),make('small',[plain(model.race),plain(model.element||c.element)].filter(Boolean).join(' · ')||'专属天赋'));stage.append(head);
   const nodes=make('div');nodes.className='a885-nodes';stage.append(nodes);const meter=make('div');meter.className='a885-meter';stage.append(meter);
   const detail=make('div');detail.className='a885-detail';shell.append(stage,detail);report.append(shell);const quality=make('button','关闭星晶动效');quality.type='button';quality.className='a887-quality';quality.style.cssText='min-height:44px;justify-self:end;font-size:12px';let reduced=false;try{reduced=localStorage.getItem('astralCrystalStatic887')==='1'}catch{}function setMotion(){shell.classList.toggle('a887-static',reduced);quality.textContent=reduced?'开启星晶动效':'关闭星晶动效';quality.setAttribute('aria-pressed',String(reduced))}quality.onclick=()=>{reduced=!reduced;try{localStorage.setItem('astralCrystalStatic887',reduced?'1':'0')}catch{}setMotion()};report.insertBefore(quality,shell);setMotion();
   let chosen=Math.max(0,Math.min(selected,rows.length-1));const originalStamp=signature(c);
   let crystalSerial887=0;
   function crystal(i,active=false,selected=false){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 120 120');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','a887-crystal'+(active?' lit':'')+(selected?' selected':''));
    const uid='astral887-'+(++crystalSerial887)+'-'+Math.random().toString(36).slice(2,9);
    const add=(tag,attrs,parent=svg)=>{const p=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))p.setAttribute(k,v);parent.append(p);return p};
    const defs=add('defs',{}), ref=k=>'url(#'+uid+'-'+k+')';
    function gradient(k,stops,radial=false){const g=add(radial?'radialGradient':'linearGradient',radial?{id:uid+'-'+k,cx:'.35',cy:'.26',r:'.8'}:{id:uid+'-'+k,x1:'0',y1:'0',x2:'.85',y2:'1'},defs);for(const [o,color,opacity=1] of stops)add('stop',{offset:o,'stop-color':color,'stop-opacity':opacity},g)}
    gradient('gold',active?[[0,'#fff9e7'],[.28,'#e9c77c'],[.48,'#fffbe8'],[.72,'#b48b4c'],[1,'#fce4ab']]:[[0,'#68788a'],[.5,'#354454'],[1,'#718095']]);
    gradient('glass',active?[[0,'#ffffff'],[.3,'currentColor'],[.67,'currentColor'],[1,'#e6faff']]:[[0,'#75879a'],[.35,'#36465a'],[.7,'#17283b'],[1,'#495b70']]);
    gradient('core',active?[[0,'#ffffff'],[.45,'#ffffff'],[.78,'currentColor'],[1,'#c6eaff']]:[[0,'#66778b'],[.55,'#35465b'],[1,'#1a2838']],true);
    gradient('light',[[0,'currentColor',active?.95:.23],[.55,'currentColor',active?.45:.08],[1,'currentColor',0]],true);
    gradient('silver',active?[[0,'#ffffff'],[.35,'#c3e5ff'],[.55,'#ffffff'],[1,'#a6c7e7']]:[[0,'#697b90'],[.55,'#415266'],[1,'#26384b']]);
    const points=(r1,r2)=>Array.from({length:12},(_,j)=>{const a=(j*30-90)*Math.PI/180,r=j%2?r2:r1;return [60+Math.cos(a)*r,60+Math.sin(a)*r]});
    const pair=p=>p.map(x=>x.toFixed(2)).join(',');const poly=p=>p.map(pair).join(' ');
    const outer=points(47,27),rim=points(44,25),face=points(41,23),mid=points(29,16),hex=Array.from({length:6},(_,j)=>[60+Math.sin(j*Math.PI/3)*17,60-Math.cos(j*Math.PI/3)*17]);
    // V3.1: no external halo or orbit; preserve crystal facets and internal flow.
    const body=add('g',{class:'a887-body',opacity:active?'1':'.88'});
    add('polygon',{points:poly(outer),fill:ref('gold'),stroke:'#fff4d2','stroke-width':'.7'},body);
    add('polygon',{points:poly(rim),fill:ref('silver'),stroke:'#ffffff','stroke-width':'.5'},body);
    add('polygon',{points:poly(face),fill:ref('glass'),stroke:'#cce8ff','stroke-width':'.7'},body);
    const shade=['#ffffff','#dff7ff','#ffffff','#385785','#16294e','#c4e8ff'];
    for(let j=0;j<12;j++){const k=(j+1)%12;add('polygon',{points:poly([face[j],face[k],mid[k],mid[j]]),fill:shade[j%6],'fill-opacity':j%2?'.27':'.52',stroke:'#e4f3ff','stroke-opacity':'.55','stroke-width':'.38'},body);add('polygon',{points:poly([mid[j],mid[k],[60,60]]),fill:j%3===0?'#ffffff':'currentColor','fill-opacity':j%3===0?'.45':'.45',stroke:'#dff5ff','stroke-opacity':'.25','stroke-width':'.3'},body)}
    add('polygon',{points:poly(hex),fill:ref('core'),stroke:'#fff2d5','stroke-width':'.9'},body);
    for(let j=0;j<6;j++)add('polygon',{points:poly([hex[j],hex[(j+1)%6],[60,60]]),fill:j<2?'#ffffff':j<4?'#203b69':'#d5f1ff','fill-opacity':j<2?'.58':'.34'},body);
    add('polygon',{points:'60,45 70,60 60,75 50,60',fill:ref('core'),stroke:'#f8ffff','stroke-width':'.8',class:'a887-core'},body);
    add('path',{d:'M60 45L60 75 50 60Z',fill:'#fff','fill-opacity':'.46'},body);
    for(let j=0;j<6;j++){const p=face[j*2],q=mid[j*2];add('path',{d:'M'+pair(p)+'L'+pair(q),stroke:'#fff','stroke-width':'.8','stroke-opacity':'.85'},body)}
    const spark=(x,y,r)=>'M'+x+' '+(y-r)+'L'+(x+r*.23)+' '+(y-r*.23)+' '+(x+r)+' '+y+' '+(x+r*.23)+' '+(y+r*.23)+' '+x+' '+(y+r)+' '+(x-r*.23)+' '+(y+r*.23)+' '+(x-r)+' '+y+' '+(x-r*.23)+' '+(y-r*.23)+'Z';
    if(active){const particles=add('g',{class:'a887-particles',fill:'#f1fbff'},body);for(const [x,y,r] of [[60,20,3],[35,40,2],[78,49,1.5],[49,82,2],[82,72,3]])add('path',{d:spark(x,y,r)},particles);add('path',{d:'M36 42L53 33 76 49 85 65',fill:'none',stroke:'currentColor','stroke-width':'1.5','stroke-linecap':'round',class:'a887-flow'},body)}
    if(active){add('polygon',{points:poly(face),fill:'none',stroke:'#ffffff','stroke-width':'1.8','stroke-linejoin':'round'},body);add('polygon',{points:'60,47 68,60 60,73 52,60',fill:'#ffffff',stroke:'currentColor','stroke-width':'.7'},body)}
    return svg
   }
   const mark=()=>{if(preview||root.__aiyerReadOnlyRecovery)return;if(!pending){pending=rows;stamp=originalStamp}save.disabled=false};
   function paint(){nodes.replaceChildren();detail.replaceChildren();meter.replaceChildren();const count=rows.filter(r=>r.active).length;meter.append(make('small','天赋激活 '+count+' / 4'));const track=make('div');track.className='a885-track';for(let i=0;i<4;i++){const seg=make('i');seg.className=rows[i]?.active?'active':'';track.append(seg)}meter.append(track);
    rows.forEach((row,i)=>{const btn=make('button');btn.type='button';btn.className='a885-node'+(row.active?' active':'');btn.setAttribute('aria-pressed',String(i===chosen));const text=make('span');text.append(make('small','0'+(i+1)),make('strong',row.name||'未生成'));const state=make('small',row.active?'✦ 已激活':'未激活');state.className='a888-state';text.append(state);btn.append(crystal(i,!!row.active,i===chosen),text);btn.onclick=()=>{chosen=selected=i;paint()};nodes.append(btn)});
    const row=rows[chosen];if(!row)return;const top=make('div');top.className='a885-detailhead';top.append(make('small','TALENT / 0'+(chosen+1)),make('strong',row.name||'未生成'));detail.append(top);
    const hero=make('div');hero.className='a885-hero'+(row.active?' active':'');const left=make('button','‹'),right=make('button','›');left.type=right.type='button';left.setAttribute('aria-label','上一项天赋');right.setAttribute('aria-label','下一项天赋');left.disabled=chosen===0;right.disabled=chosen===rows.length-1;left.onclick=()=>{chosen=selected=chosen-1;paint()};right.onclick=()=>{chosen=selected=chosen+1;paint()};const gem=make('div');gem.className='a885-gem';gem.append(crystal(chosen,!!row.active,true));hero.append(left,gem,right);detail.append(hero);
    const effect=make('div');effect.className='a885-effect';effect.append(make('small','天赋效果'));const p=make('p');const desc=row.effect||(preview?'点击生成四个专属天赋。':'旧版建议未保存效果，请重新生成。');for(const part of desc.split(/(\d+(?:\.\d+)?%)/g)){p.append(/^\d+(?:\.\d+)?%$/.test(part)?make('b',part):document.createTextNode(part))}effect.append(p);detail.append(effect);
    if(preview){detail.append(make('p','尚未生成专属天赋。'));return}
    const act=make('button',row.active?'已激活 · 点击取消':'激活当前天赋');act.type='button';act.className='a885-activate'+(row.active?' active':'');act.disabled=!!root.__aiyerReadOnlyRecovery;act.onclick=()=>{row.active=!row.active;mark();paint()};detail.append(act);
    const edit=make('details');edit.append(make('summary','调整天赋名称与效果'));for(const [label,key] of [['天赋名称','name'],['完整效果描述','effect']]){const l=make('label',label),inp=make(key==='effect'?'textarea':'input');inp.value=row[key]||'';inp.disabled=!!root.__aiyerReadOnlyRecovery;inp.oninput=()=>{row[key]=inp.value;if(key==='effect'){row.values={};delete row.mechanism;row.issues=['手动编辑效果，需重新校验数值机制']}mark()};inp.onchange=()=>paint();l.append(inp);edit.append(l)}detail.append(edit);
    const evidence=make('details');evidence.append(make('summary','人设生成依据'));for(const v of row.evidence||[])evidence.append(make('p',v));for(const v of row.issues||[])evidence.append(make('p',v));detail.append(evidence,make('small','激活状态为数值设计记录，尚未接入战斗结算。'));
   }paint();
  }
  function render(rows){if(kind==='skills'){renderSkills(rows);return}renderTalent884(rows);return;report.replaceChildren();for(const row of rows){const d=make('details');d.open=true;d.append(make('summary',(kind==='skills'?(row.type==='衍生技Ⅰ'?'衍生技':row.type||skillType(row.slot,companion)):(row.slot+1))+' · '+row.name+(kind==='talents'?(row.active?'（已激活）':'（未激活）'):'')));
   let detailRefresh=()=>{};
   if(kind==='skills'){
    const box=make('div');box.style.cssText='border:1px solid #a9c9e5;border-radius:10px;padding:12px;margin:10px 0;background:rgba(120,170,215,.07)';
    const heading=make('h4','能力详情 · 数值化技能描述');heading.style.cssText='margin:0 0 8px;color:inherit';box.append(heading);
    const source=make('p',row.originalText||'旧版建议未保存原文，请重新生成。');source.style.whiteSpace='pre-wrap';box.append(source);
    const list=make('div');box.append(list);
    detailRefresh=()=>{row.details=detailLines(row);list.replaceChildren();for(const l of row.details){const p=make('p');const b=make('strong',l.label+'：');const value=make('span',l.text);value.style.cssText='font-weight:600;color:inherit';p.append(b,value,make('small','（'+l.source+'）'));list.append(p)}if(!row.details.length)list.append(make('p','暂无可明确数值化的效果；保留原技能描述。'));};detailRefresh();d.append(box);
    const edit=make('details');edit.append(make('summary','调整技能倍率与分段'));
    for(const [k,f] of Object.entries(row.formula||{})){const label=make('label',(fields[k]||k)+' · '+statNames[f.stat]+'倍率（%）'),input=make('input');input.type='number';input.min='0';input.step='0.1';input.value=String(f.percent);input.addEventListener('input',()=>{if(input.value!==''&&input.checkValidity()&&Number.isFinite(input.valueAsNumber)){f.percent=input.valueAsNumber;const v=root.aiyerCombatAdapterV52.formulaValue(f,root.aiyerCombatAdapterV52.resolveStats(modelFor(c),{}));if(v!==null)row.values[k]=round(v);detailRefresh()}});label.append(input);edit.append(label)}
    for(const p of row.phases||[]){for(const [key,title,step] of [['percent','倍率（%）','0.1'],['hits','段内次数','1']]){const label=make('label',p.label+' '+title),input=make('input');input.type='number';input.min=key==='hits'?'1':'0';input.step=step;input.value=String(p[key]);input.addEventListener('input',()=>{if(input.value!==''&&input.checkValidity()&&Number.isFinite(input.valueAsNumber)){p[key]=input.valueAsNumber;detailRefresh()}});label.append(input);edit.append(label)}}
    if(edit.children.length>1)d.append(edit);
   }
   if(row.mechanisms?.length)d.append(make('p','识别机制：'+row.mechanisms.join('、')));

   for(const [k,v] of Object.entries(row.values)){if(kind==='skills'&&row.formula?.[k])continue;const label=make('label',fields[k]||k),input=make('input');input.type='number';input.min='0';input.step=k==='cost'?'1':'any';input.value=String(v);input.addEventListener('input',()=>{if(input.value!==''&&input.checkValidity()&&Number.isFinite(input.valueAsNumber)){row.values[k]=input.valueAsNumber;if(row.formula?.[k]){delete row.formula[k];status.textContent='已手动覆盖 '+(fields[k]||k)+' 的倍率换算结果。';}}else row.values[k]=null;detailRefresh()});label.append(input);d.append(label)}
   if(row.evidence?.length)d.append(make('p',row.evidence.join('；')));if(row.issues?.length)d.append(make('p','待确认：'+row.issues.join('；')));report.append(d)}}
  if(companion&&kind==='talents')section.insertBefore(make('p','伴生器原档案没有独立四天赋槽位；此页提供四个独立数值设计建议位，不读取通用人设天赋，也不改变固定种族天赋。'),actions);
  const saved=dataFor(c)?.effectDesignV57?.[kind];if(Array.isArray(saved)){const history=kind==='skills'&&saved.length>=5?[saved[0],saved[1],saved[2],saved[4]]:saved;render(JSON.parse(JSON.stringify(history)));status.textContent='已保存的历史建议；重新分析可更新。'}else if(kind==='skills'){const m=modelFor(c),a=m.skills||[],src=a.length>=5?[a[0],a[1],a[2],a[4]]:a;renderSkills(Array.from({length:4},(_,i)=>({slot:i,type:skillType(i),name:plain(src[i]?.name)||'未设置',originalText:originalText(src[i]||{}),values:{}})),true);}
  if(kind==='talents'&&(!Array.isArray(saved)||!saved.length))renderTalent884(Array.from({length:4},(_,i)=>({slot:i,name:'天赋 '+(i+1),active:false,values:{}})),true);
  button.onclick=()=>{const p=root.aiyerProfileBridge?.getCurrent?.();if(p!==c)return;if(companion)root.aiyerFlushCompanionRich?.();else root.aiyerRich510?.flushGeneral?.();pending=kind==='skills'?mergeLocked605(displayedSkills,generate(p)):generate(p);stamp=signature(p);render(pending);save.disabled=!!root.__aiyerReadOnlyRecovery;status.textContent='建议已生成；可修改后确认保存。'};
  redesign.onclick=()=>{const p=root.aiyerProfileBridge?.getCurrent?.();if(p!==c)return;if(companion)root.aiyerFlushCompanionRich?.();else root.aiyerRich510?.flushGeneral?.();const generated=redesignSkills(p);if(displayedSkills?.some((r,i)=>r.locked605&&r.link604?.kit!==generated[i]?.link604?.kit)){status.textContent='锁定技能与新联动体系不兼容，请先解锁。';return}pending=mergeLocked605(displayedSkills,generated);stamp=signature(p);render(pending);save.disabled=!!root.__aiyerReadOnlyRecovery;status.textContent='原创四技能方案已生成，原技能未修改。';};
  save.onclick=()=>{const p=root.aiyerProfileBridge?.getCurrent?.();if(!pending||p!==c||signature(p)!==stamp||root.__aiyerReadOnlyRecovery){status.textContent='角色资料已变化或处于只读状态，请重新生成。';return}if(kind==='skills'&&!validSkills605(pending)){status.textContent='请修正四技能数值。';return}if(pending.some(r=>Object.entries(r.values).some(([k,v])=>n(v)===null||(['cost','interval','durationTurns','controlTurns','maxTargets','maxProjectiles','supportTurns','minRound'].includes(k)&&!Number.isInteger(v)))||Object.values(r.formula||{}).some(f=>n(f.percent)===null)||(r.phases||[]).some(p=>n(p.percent)===null||!Number.isInteger(p.hits)||p.hits<1))){status.textContent='请修正无效数值。';return}if(!confirm('保存独立数值建议？原技能和天赋不会被覆盖。'))return;
   if(companion){p.companionProfile472??={};p.companionProfile472.numericDesign840??={};}const data=dataFor(p);if(!data){status.textContent='数值档案未初始化';return}const previous=data.effectDesignV57;data.effectDesignV57={...previous,[kind]:JSON.parse(JSON.stringify(pending))};if(root.aiyerProfileBridge.flushSave()!==true){data.effectDesignV57=previous;status.textContent='保存未确认，请检查存储。';return}pending=null;save.disabled=true;status.textContent='数值建议已保存。';invalidate?.();};
 }
}
root.aiyerEffectDesignV57={mount,skillSuggestions,talentSuggestions,modelFor,skillType,detailLines,phaseRows,redesignSkills,originalSkillNames,phaseTotals602,mechanismKeys602,growth603,growthMetrics603,linkage604,linkRule604,linkAction604,mergeLocked605,singleSkill605,validSkills605,normalizePlans605,profileFeatures606,personalize606,synergy607,manaPreview607};
})(window);
