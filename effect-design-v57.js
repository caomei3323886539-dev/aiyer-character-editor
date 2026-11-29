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
function skillSuggestions(c){
 c=modelFor(c);
 const api=root.aiyerCombatAdapterV52;
 const stats=api.resolveStats(c,{}),role=plain(c.combat?.meta?.position||c.role),race=plain(c.race);
 return (c.skills||[]).slice(0,5).map((s,i)=>{
  const text=plain(s.effect||s.description),named=!!plain(s.name),formula=api.inferFormula(s),inferred=api.inferSkill(s,stats);
  const issues=[],values={},evidence=[];
  if(!named&&!text)return {slot:i,name:'未设置',values,issues:['未填写技能'],evidence};
  const cost=api.costOf(s.cost,stats.mp),interval=api.cooldownOf(s.cooldown);
  if(cost!==null)values.cost=cost;
  else if(!plain(s.cost)&&stats.mp!==null&&text&&!/被动|条件|每回合|持续|召唤/.test(text)){const pct=[0,.08,.12,.12,.25][i];values.cost=Math.round(stats.mp*pct);evidence.push('暂定槽位消耗建议：'+pct*100+'%最大魔力')}
  else issues.push('魔力消耗需确认');
  if(interval!==null)values.interval=interval;
  else if(!plain(s.cooldown)&&text&&!/被动|条件|每回合|持续|召唤/.test(text)){values.interval=[1,3,4,4,6][i];evidence.push('暂定槽位冷却建议')}
  else issues.push('释放间隔需确认');
  for(const [k,v] of Object.entries(inferred.fields))if(k!=='conditionsConfirmed')values[k]=v;
  for(const [k,f] of Object.entries(formula)){delete values[k];const v=api.formulaValue(f,stats);if(v===null)issues.push(k+'：缺少对应基础属性');else {values[k]=round(v);evidence.push(f.source+'（当前属性换算）')}}
  if(inferred.issues.length)issues.push(...inferred.issues);
  if(!text)issues.push('缺少技能效果描述');
  const complex=/若|当|每次|概率|持续|叠加|连击|召唤|额外|根据/.test(text);
  if(!complex&&text&&!/\d/.test(text)){
   const factor=[1,1.8,2.1,2.1,3.5][i]*(role.includes('输出')?1.1:1);
   if(/伤害|攻击/.test(text)&&stats.attack!==null){values.damage=round(stats.attack*factor);evidence.push('试算攻击倍率 '+round(factor*100)+'%')}
   if(/治疗|恢复生命/.test(text)&&stats.hp!==null){values.heal=round(stats.hp*[.04,.08,.1,.1,.18][i]*(role.includes('治疗')?1.15:1));evidence.push('试算生命比例治疗')}
   if(/护盾/.test(text)&&stats.defense!==null){values.shield=round(stats.defense*factor*(role.includes('坦克')?1.2:1));evidence.push('试算防御倍率护盾')}
  }
  return {slot:i,name:plain(s.name)||'技能 '+(i+1),values,formula,issues,evidence,role,race};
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
const fields={cost:'魔力消耗',interval:'释放间隔',damage:'伤害',heal:'治疗',shield:'护盾',manaGain:'回魔',hpCost:'生命消耗',supportTurns:'支援回合',minRound:'最早释放回合',...attrs};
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
  function render(rows){report.replaceChildren();for(const row of rows){const d=make('details');d.open=true;d.append(make('summary',(row.slot+1)+' · '+row.name+(kind==='talents'?(row.active?'（已激活）':'（未激活）'):'')));
   for(const [k,v] of Object.entries(row.values)){const label=make('label',fields[k]||k),input=make('input');input.type='number';input.min='0';input.step='any';input.value=String(v);input.addEventListener('input',()=>{if(input.value!==''&&input.checkValidity()&&Number.isFinite(input.valueAsNumber))row.values[k]=input.valueAsNumber;else row.values[k]=null});label.append(input);d.append(label)}
   if(row.evidence?.length)d.append(make('p',row.evidence.join('；')));if(row.issues?.length)d.append(make('p','待确认：'+row.issues.join('；')));report.append(d)}}
  if(companion&&kind==='talents')section.insertBefore(make('p','伴生器原档案没有独立四天赋槽位；此页提供四个独立数值设计建议位，不读取通用人设天赋，也不改变固定种族天赋。'),actions);
  const saved=dataFor(c)?.effectDesignV57?.[kind];if(Array.isArray(saved)){render(JSON.parse(JSON.stringify(saved)));status.textContent='已保存的历史建议；重新分析可更新。'}
  button.onclick=()=>{const p=root.aiyerProfileBridge?.getCurrent?.();if(p!==c)return;if(companion)root.aiyerFlushCompanionRich?.();else root.aiyerRich510?.flushGeneral?.();pending=generate(p);stamp=signature(p);render(pending);save.disabled=!!root.__aiyerReadOnlyRecovery;status.textContent='建议已生成；可修改后确认保存。'};
  save.onclick=()=>{const p=root.aiyerProfileBridge?.getCurrent?.();if(!pending||p!==c||signature(p)!==stamp||root.__aiyerReadOnlyRecovery){status.textContent='角色资料已变化或处于只读状态，请重新生成。';return}if(pending.some(r=>Object.values(r.values).some(v=>n(v)===null))){status.textContent='请修正无效数值。';return}if(!confirm('保存独立数值建议？原技能和天赋不会被覆盖。'))return;
   if(companion){p.companionProfile472??={};p.companionProfile472.numericDesign840??={};}const data=dataFor(p);if(!data){status.textContent='数值档案未初始化';return}const previous=data.effectDesignV57;data.effectDesignV57={...previous,[kind]:JSON.parse(JSON.stringify(pending))};if(root.aiyerProfileBridge.flushSave()!==true){data.effectDesignV57=previous;status.textContent='保存未确认，请检查存储。';return}pending=null;save.disabled=true;status.textContent='数值建议已保存。';invalidate?.();};
 }
}
root.aiyerEffectDesignV57={mount,skillSuggestions,talentSuggestions,modelFor};
})(window);
