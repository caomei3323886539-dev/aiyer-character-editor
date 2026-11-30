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
function skillSuggestions(c){
 c=modelFor(c);
 const companion=c.characterType==='companion',api=root.aiyerCombatAdapterV52,stats=api.resolveStats(c,{}),role=plain(c.combat?.meta?.position||c.role),race=plain(c.race),attackType=plain(c.combat?.meta?.attackType||c.profilePosition);
 const templates={普通攻击:[1,0,1,.03],主力技:[2,.10,3,.10],衍生技:[1.45,.06,2,.07],绝招:[4,.25,6,.22]};
 const source=c.skills||[];const active=source.length>=5?[source[0],source[1],source[2],source[4]]:source;
 const mana=stats.mp??1000, provisionalMana=stats.mp===null;
 return Array.from({length:4},(_,i)=>{
  const s=active[i]||{},type=skillType(i,companion),group=type.startsWith('衍生技')?'衍生技':type,t=templates[group];
  const text=plain([s.description,s.effect].filter(Boolean).join('；')),name=plain(s.name)||'未设置',formula=api.inferFormula(s),inferred=api.inferSkill(s,stats),values={},issues=[],evidence=[],mechanisms=[],suggestedFormula={};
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
  return {slot:i,type,name,values,formula:suggestedFormula,issues:[...new Set(issues)],evidence,mechanisms,role,race};
 });
}
function talentSuggestions(c){
 c=modelFor(c);
 const role=plain(c.combat?.meta?.position||c.role),race=plain(c.race);
 const slots=c.combat?.talents||[];
 return Array.from({length:4},(_,i)=>{
  const t=slots[i]||{},text=plain(t.effect),bonus=plain(t.bonus),name=plain(t.name),values={},issues=[],evidence=[];
  if(!name&&!text&&!bonus)return {slot:i,name:'未设置',active:false,values,issues:['未填写天赋'],evidence};
  const map=[['hp','生命(?:值)?'],['mp','魔力(?:值)?'],['attack','攻击(?:力)?'],['defense','防御(?:力)?'],['speed','速度']];
  for(const [k,pattern] of map){const m=bonus.normalize('NFKC').match(new RegExp('^'+pattern+'\\s*(?:提高|增加|\\+)?\\s*(\\d+(?:\\.\\d+)?)\\s*%$'));if(m){values[k]=Number(m[1]);evidence.push('读取原属性加成：'+bonus)}}
  if(!Object.keys(values).length&&!bonus&&!/若|当|概率|叠加|每次|转化|降低|减少|消耗|持续|免疫|额外/.test(text)){
   for(const [k,pattern] of map){if(new RegExp(pattern+'\\s*(?:提高|增加|提升)').test(text)) {const favored=(k==='attack'&&role.includes('输出'))||(k==='defense'&&role.includes('坦克'))||(k==='mp'&&/治疗|召唤|辅助/.test(role));values[k]=favored?12:8;evidence.push('暂定属性增益建议：'+attrs[k]);break}}
  }
  if(!Object.keys(values).length)issues.push('无明确的单项百分比增益，需确认原机制');
  return {slot:i,name:name||'天赋 '+(i+1),active:t.active===true,values,issues,evidence,role,race};
 });
}
const fields={rangeMeters:'作用范围（米，按原文）',maxTargets:'最大人数',maxProjectiles:'最大投射物数量',durationTurns:'持续回合（建议）',cost:'魔力消耗（整数点）',costPercent:'魔力消耗比例 %',damagePercent:'伤害倍率 %',healPercent:'治疗倍率 %',shieldPercent:'护盾倍率 %',manaGainPercent:'回魔倍率 %',controlTurns:'控制持续回合',interval:'释放间隔（冷却+1）',damage:'伤害',heal:'治疗',shield:'护盾',manaGain:'回魔',hpCost:'生命消耗',supportTurns:'支援回合',minRound:'最早释放回合',...attrs};
function mount(host,c,invalidate){
 const companion=c.characterType==='companion';
 const dataFor=p=>companion?p.companionProfile472?.numericDesign840:p.combat?.numericDesign;
 const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
 const signature=p=>{const m=modelFor(p);return JSON.stringify([p.characterType,m.skills,m.combat?.talents,m.combat?.numericDesign?.stats,m.race,m.role,m.combat?.meta])};
 for(const [kind,id,title,generate] of [['skills','v57SkillGen','技能数值生成',skillSuggestions],['talents','v57TalentGen','四天赋数值生成',talentSuggestions]]){
  const section=make('section');section.id=id;section.className='v830-personal';
  section.append(make('h4','✧ '+(companion&&kind==='skills'?'伴生器技能数值生成':title)),make('p','按当前档案生成独立建议。暂定系数不是正式规则；仅保存建议，不覆盖原技能、天赋或激活状态。'));
  const button=make('button','分析并生成建议'),save=make('button','确认保存数值建议'),report=make('div'),status=make('p');button.type=save.type='button';save.disabled=true;status.setAttribute('role','status');
  const actions=make('div');actions.className='numactions';actions.append(button,save);section.append(actions,status,report);host.querySelector('.numlab').append(section);
  let pending=null,stamp='';
  function render(rows){report.replaceChildren();for(const row of rows){const d=make('details');d.open=true;d.append(make('summary',(kind==='skills'?(row.type==='衍生技Ⅰ'?'衍生技':row.type||skillType(row.slot,companion)):(row.slot+1))+' · '+row.name+(kind==='talents'?(row.active?'（已激活）':'（未激活）'):'')));
   if(row.mechanisms?.length)d.append(make('p','识别机制：'+row.mechanisms.join('、')));
   if(kind==='skills')for(const [k,f] of Object.entries(row.formula||{}))d.append(make('p',(fields[k]||k)+'：'+(attrs[f.stat]||f.stat)+' × '+f.percent+'%（'+f.source+'；手动修改固定数值后以手动值为准）'));
   for(const [k,v] of Object.entries(row.values)){const label=make('label',fields[k]||k),input=make('input');input.type='number';input.min='0';input.step=k==='cost'?'1':'any';input.value=String(v);input.addEventListener('input',()=>{if(input.value!==''&&input.checkValidity()&&Number.isFinite(input.valueAsNumber)){row.values[k]=input.valueAsNumber;if(row.formula?.[k]){delete row.formula[k];status.textContent='已手动覆盖 '+(fields[k]||k)+' 的倍率换算结果。';}}else row.values[k]=null});label.append(input);d.append(label)}
   if(row.evidence?.length)d.append(make('p',row.evidence.join('；')));if(row.issues?.length)d.append(make('p','待确认：'+row.issues.join('；')));report.append(d)}}
  if(companion&&kind==='talents')section.insertBefore(make('p','伴生器原档案没有独立四天赋槽位；此页提供四个独立数值设计建议位，不读取通用人设天赋，也不改变固定种族天赋。'),actions);
  const saved=dataFor(c)?.effectDesignV57?.[kind];if(Array.isArray(saved)){const history=kind==='skills'&&saved.length>=5?[saved[0],saved[1],saved[2],saved[4]]:saved;render(JSON.parse(JSON.stringify(history)));status.textContent='已保存的历史建议；重新分析可更新。'}
  button.onclick=()=>{const p=root.aiyerProfileBridge?.getCurrent?.();if(p!==c)return;if(companion)root.aiyerFlushCompanionRich?.();else root.aiyerRich510?.flushGeneral?.();pending=generate(p);stamp=signature(p);render(pending);save.disabled=!!root.__aiyerReadOnlyRecovery;status.textContent='建议已生成；可修改后确认保存。'};
  save.onclick=()=>{const p=root.aiyerProfileBridge?.getCurrent?.();if(!pending||p!==c||signature(p)!==stamp||root.__aiyerReadOnlyRecovery){status.textContent='角色资料已变化或处于只读状态，请重新生成。';return}if(pending.some(r=>Object.entries(r.values).some(([k,v])=>n(v)===null||(k==='cost'&&!Number.isInteger(v))))){status.textContent='请修正无效数值。';return}if(!confirm('保存独立数值建议？原技能和天赋不会被覆盖。'))return;
   if(companion){p.companionProfile472??={};p.companionProfile472.numericDesign840??={};}const data=dataFor(p);if(!data){status.textContent='数值档案未初始化';return}const previous=data.effectDesignV57;data.effectDesignV57={...previous,[kind]:JSON.parse(JSON.stringify(pending))};if(root.aiyerProfileBridge.flushSave()!==true){data.effectDesignV57=previous;status.textContent='保存未确认，请检查存储。';return}pending=null;save.disabled=true;status.textContent='数值建议已保存。';invalidate?.();};
 }
}
root.aiyerEffectDesignV57={mount,skillSuggestions,talentSuggestions,modelFor,skillType};
})(window);
