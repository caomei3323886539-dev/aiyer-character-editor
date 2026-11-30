/* V5.4: optional workbench panel; no automatic persistence. */
(function(root){
'use strict';
const labels={hp:'生命',mp:'魔力',attack:'攻击',defense:'防御',speed:'速度'};
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);return e};
const fmt=v=>Number.isFinite(v)?Number(v.toFixed(2)).toLocaleString('zh-CN'):'—';
function mount(host,c,invalidate){
 const section=host.querySelector('#v835Personal');if(!section||c.characterType==='companion')return null;
 const old=section.querySelector('[data-v54]');if(old)old.remove();
 const panel=el('details');panel.dataset.v54='1';panel.className='v830-personal';panel.style.cssText='margin:12px 0;padding:12px;border:1px solid #96bce6;border-radius:12px;min-width:0;overflow:hidden';
 const summary=el('summary','✧ V5.6 战斗循环与动态倍率');panel.append(summary);
 const saved=c.combat?.numericDesign?.cycleV54||{};
 const enabled=el('input');enabled.type='checkbox';enabled.checked=saved.enabled===true;
 const enableLabel=el('label');enableLabel.append(enabled,document.createTextNode(' 启用 V5 动态权重（未启用时保留 V4）'));panel.append(enableLabel);
 panel.append(el('p','每回合一次主动行动，冷却 N 回合 = 释放间隔 N+1。缺失数据不会猜测；明确无效果填 0。'));
 const fields={};const skillFields={};const talentFields={};const formulaFields={};
 function numberField(parent,name,value,min=0,max=1e12,step='any'){
  const label=el('label',name);const input=el('input');input.type='number';input.min=String(min);input.max=String(max);input.step=step;input.value=value??'';label.append(input);parent.append(label);return input;
 }
 function checkField(parent,name,value){
  const label=el('label');const input=el('input');input.type='checkbox';input.checked=value===true;label.append(input,document.createTextNode(' '+name));parent.append(label);return input;
 }
 function grid(parent){const g=el('div');g.className='numgrid';parent.append(g);return g}
 const g=grid(panel);
 for(const [k,n,max] of [['manaRegen','每回合魔力恢复',1e12],['incomingPerTurn','每回合预期承伤',1e12],['attackBenefit','攻击属性收益（0–1）',1],['defenseBenefit','防御属性收益（0–1）',1],['speedBenefit','行动机制收益（0–1）',1]])fields[k]=numberField(g,n,saved[k],0,max);
 const stats=c.combat?.numericDesign?.stats||{};
 fields.manaMax=numberField(g,'模拟魔力上限',saved.manaMax??stats.mp?.base);
 fields.hpMax=numberField(g,'模拟生命上限',saved.hpMax??stats.hp?.base,1);
 const skills=Array.isArray(c.skills)?c.skills.slice(0,4):[];
 skills.forEach((s,i)=>{
  if(!s.name&&!s.description&&!s.effect)return;
  const d=el('details');d.append(el('summary','技能 '+(i+1)+' · '+String(s.name||'未命名')));
  d.append(el('p','档案消耗：'+String(s.cost||'未填写')+'；冷却：'+String(s.cooldown||'未填写')));
  const g=grid(d),x=saved.skills?.[String(i)]||{},f={};
  for(const [k,n,step] of [['cost','消耗覆盖（留空读取档案）','any'],['interval','释放间隔覆盖（留空读取档案）','1'],['priority','释放优先级','1'],['damage','单次伤害','any'],['heal','单次治疗','any'],['shield','单次护盾','any'],['manaGain','施法回魔','any'],['hpCost','自身生命消耗','any'],['supportTurns','支援持续回合','1'],['minRound','最早释放回合','1']])f[k]=numberField(g,n,x[k],k==='interval'||k==='minRound'?1:0,1e12,step);
  const linked=root.aiyerCombatAdapterV52.inferFormula(s);formulaFields[String(i)]={};for(const [k,v] of Object.entries(linked)){const box=checkField(d,'动态倍率：'+v.source+'（固定值优先）',x.formulaFields?.includes(k)??(x[k]===undefined));formulaFields[String(i)][k]=box;}
  f.conditionsConfirmed=checkField(d,'已确认当前简化规则可表达该技能的触发条件',x.conditionsConfirmed);
  skillFields[String(i)]=f;panel.append(d);
 });
 function talentBlock(id,name,x){
  const d=el('details');d.append(el('summary',name));const g=grid(d),f={};
  for(const [k,n,max,step] of [['costReduction','魔力减耗比例（0–0.9）',.9,'any'],['manaRegen','每回合回魔',1e12,'any'],['onCastMana','施法回魔',1e12,'any'],['cooldownReduction','冷却缩减回合',120,'1'],['damageBonus','伤害增幅比例',10,'any']])f[k]=numberField(g,n,x?.[k],0,max,step);
  const label=el('label','作用技能');const select=el('select');const all=el('option','全部技能');all.value='';select.append(all);
  skills.forEach((s,i)=>{const o=el('option',String(s.name||'技能'+(i+1)));o.value=String(i);select.append(o)});select.value=x?.skillId??'';label.append(select);g.append(label);f.skillId=select;
  f.confirmed=checkField(d,'确认已填写适用效果（无效果填 0）',x?.confirmed);
  talentFields[id]=f;panel.append(d);
 }
 (c.combat?.talents||[]).forEach((t,i)=>{if(t.active===true)talentBlock(String(i),'已激活天赋 · '+String(t.name||i+1),saved.talents?.[i])});
 talentBlock('race','种族天赋 · '+String(c.race||'未设置'),{...saved.raceTalent,confirmed:saved.raceTalentConfirmed});
 if(c.talentEffect||c.talentFree||c.talent)talentBlock('profile','人物固有天赋',{...saved.profileTalent,confirmed:saved.profileTalentConfirmed});
 const auto=el('button','自动识别已有技能参数');auto.type='button';auto.style.minHeight='44px';panel.append(auto);
 const status=el('p');status.setAttribute('role','status');panel.append(status);
 auto.addEventListener('click',()=>{
  const api=root.aiyerCombatAdapterV52;if(!api?.inferSkill){status.textContent='识别模块未加载，请刷新页面。';return}
  let count=0;const issues=[];
  const attack=stats.attack?.base;
  for(const [id,f] of Object.entries(skillFields)){
   const skill=skills[Number(id)],a=api.inferSkill(skill,{attack});
   for(const [k,v] of Object.entries(a.fields)){
    if(k==='conditionsConfirmed'||formulaFields[id]?.[k]?.checked)continue;
    if(f[k]&&f[k].value===''){f[k].value=String(v);count++}
   }
   if(f.priority.value===''){f.priority.value=String(Number(id)+1);count++}
   if(a.issues.length)issues.push((skill.name||'技能'+(Number(id)+1))+'：'+a.issues.join('、'));
   if(a.complete&&!f.conditionsConfirmed.checked)issues.push((skill.name||'技能'+(Number(id)+1))+'：请确认识别结果及触发条件');
  }
  clear();status.textContent='已补充 '+count+' 项空白参数；已有数值未覆盖。优先级默认按技能槽位递增，可修改。'+(issues.length?' 待确认：'+issues.join('；'):' 请检查识别结果。');
 });
 const report=el('div');report.style.cssText='overflow-x:auto;max-width:100%';panel.append(report);
 const clear=()=>{report.replaceChildren();status.textContent='参数已改变，请重新生成建议。';invalidate()};
 panel.addEventListener('input',clear);panel.addEventListener('change',clear);
 section.insertBefore(panel,section.querySelector('.numactions'));
 function read(f){
  const out={};for(const [k,e] of Object.entries(f)){
   if(e.type==='checkbox')out[k]=e.checked;
   else if(e.tagName==='SELECT')out[k]=e.value;
   else if(e.value!==''){if(!e.checkValidity()||!Number.isFinite(e.valueAsNumber))throw Error('存在超出范围或不合法的数值');out[k]=e.valueAsNumber;}
  }return out;
 }
 function config(){const x={enabled:enabled.checked,...read(fields),skillSlots860:4,skills:{},talents:{}};
  for(const [id,f] of Object.entries(skillFields)){x.skills[id]=read(f);x.skills[id].formulaFields=Object.entries(formulaFields[id]||{}).filter(([k,b])=>b.checked).map(([k])=>k);}
  for(const [id,f] of Object.entries(talentFields)){const t=read(f);if(t.confirmed&&['costReduction','manaRegen','onCastMana','cooldownReduction','damageBonus'].some(k=>t[k]===undefined))throw Error('已确认天赋仍有数值缺失，请填0或具体值');
   if(id==='race'){x.raceTalentConfirmed=t.confirmed;x.raceTalent=t}
   else if(id==='profile'){x.profileTalentConfirmed=t.confirmed;x.profileTalent=t}
   else x.talents[id]=t;
  }return x}
 function table(headers,rows){const wrap=el('div');wrap.className='numscroll';const t=el('table');t.className='numtable';const head=el('tr');headers.forEach(h=>head.append(el('th',h)));t.append(head);rows.forEach(row=>{const tr=el('tr');row.forEach(v=>tr.append(el('td',v)));t.append(tr)});wrap.append(t);report.append(wrap)}
 function chart(rows,key,title,color){report.append(el('h4',title));const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 320 110');svg.setAttribute('width','100%');svg.setAttribute('role','img');svg.setAttribute('aria-label',title);const max=Math.max(1,...rows.map(r=>r[key]));const line=document.createElementNS(ns,'polyline');line.setAttribute('points',rows.map((r,i)=>(12+i*296/Math.max(1,rows.length-1))+','+(95-85*r[key]/max)).join(' '));line.setAttribute('fill','none');line.setAttribute('stroke',color);line.setAttribute('stroke-width','2');svg.append(line);report.append(svg)}
 function radar(a,b){report.append(el('h4','V4 / V5 五维权重对比'));const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 320 240');svg.setAttribute('width','100%');svg.setAttribute('role','img');svg.setAttribute('aria-label','五维权重雷达图');const ks=Object.keys(labels);const pts=(r,i)=>[160+Math.sin(i*2*Math.PI/5)*r*.46,120-Math.cos(i*2*Math.PI/5)*r*.46];function poly(values,color,opacity){const p=document.createElementNS(ns,'polygon');p.setAttribute('points',ks.map((k,i)=>pts(values[k],i).join(',')).join(' '));p.setAttribute('fill',color);p.setAttribute('fill-opacity',opacity);p.setAttribute('stroke',color);svg.append(p)}[50,100,150,200].forEach(v=>poly(Object.fromEntries(ks.map(k=>[k,v])),'#98a9bd','0'));poly(a,'#94a3b8','.12');poly(b,'#548ed0','.25');ks.forEach((k,i)=>{const t=document.createElementNS(ns,'text'),p=pts(230,i);t.setAttribute('x',p[0]);t.setAttribute('y',p[1]);t.setAttribute('text-anchor','middle');t.setAttribute('fill','currentColor');t.setAttribute('font-size','11');t.textContent=labels[k];svg.append(t)});report.append(svg);report.append(el('p','灰色：V4；蓝色：V5'))}
 function generate(profile,v4){
  report.replaceChildren();if(!enabled.checked){status.textContent='V4 模式：未启用战斗反馈。';return v4}
  panel.open=true;
  try{
   const cfg=config();const adapter=root.aiyerCombatAdapterV52,weights=root.aiyerCombatWeightsV53;let a=adapter.evaluateProfile(profile,cfg);
   if(!a.complete)throw Error(a.missing.join('；'));
   const e=a.evaluation,f=root.aiyerCombatWeightsV53.factors(e,cfg);
   if(!f.complete)throw Error(f.missing.join('；'));
   const old=Object.fromEntries(Object.keys(labels).map(k=>[k,Number(profile.combat?.numericDesign?.stats?.[k]?.base)]));
   const result=weights.allocate(v4.weights,f.factors,v4.config.locked,old);
   if(result.errors.length)throw Error(result.errors.join('；'));
   const metrics=el('div');metrics.className='a877-metrics';for(const [label,value] of [['短期平均输出',fmt(e.short.averageDamage)],['持续平均输出',fmt(e.long.averageDamage)],['长期输出保持率',e.retention===null?'不适用':fmt(e.retention*100)+'%'],['30回合剩余魔力',fmt(e.long.remainingMana)],['平均耗魔',fmt(e.long.averageCost)],['技能中断次数',fmt(e.long.blocked)]]){const item=el('div');item.className='a877-metric';item.append(el('small',label),el('strong',value));metrics.append(item)}report.append(metrics);if(a.weapon?.enabled&&a.weaponBaseline){const b=a.weaponBaseline.long;table(['星武收益（30回合）','未装备','已装备'],[['平均输出',fmt(b.averageDamage),fmt(e.long.averageDamage)],['总治疗',fmt(b.heal),fmt(e.long.heal)],['剩余魔力',fmt(b.remainingMana),fmt(e.long.remainingMana)],['中断次数',b.blocked,e.long.blocked]]);if(a.weapon.pending.length)report.append(el('p','部分联动未计入：'+a.weapon.pending.join('；')));report.append(el('p','主力/绝招触发仅识别明确的技能类型；未标注类型不自动推断。'));}
   const predicted=adapter.evaluateProfile(profile,{...cfg,attributeValues:result.values});if(predicted.complete){table(['属性变动后复算','当前','建议属性'],[['30回合平均输出',fmt(e.long.averageDamage),fmt(predicted.evaluation.long.averageDamage)],['平均耗魔',fmt(e.long.averageCost),fmt(predicted.evaluation.long.averageCost)],['技能中断',e.long.blocked,predicted.evaluation.long.blocked]]);}
   status.textContent='战斗风格：'+e.style+'；长期保持率：'+(e.retention===null?'不适用':fmt(e.retention*100)+'%')+'；种族：'+a.race;
   table(['周期','平均耗魔','平均输出','释放频率','剩余魔力','中断'],[e.short,e.mid,e.long].map(r=>[r.rounds,fmt(r.averageCost),fmt(r.averageDamage),fmt(r.castFrequency*100)+'%',fmt(r.remainingMana),r.blocked]));
   chart(e.long.rows,'mana','30回合魔力续航','#548ed0');chart(e.long.rows,'damage','30回合输出','#8575c7');
   table(['天赋协同（相对无天赋）','变化'],Object.entries({伤害:e.synergy.damage,耗魔节省:e.synergy.spent,中断减少:e.synergy.blocked,治疗:e.synergy.heal,支援覆盖率:e.synergy.supportCoverage}).map(([k,v])=>[k,fmt(v)]));
   radar(v4.weights,result.weights);
   table(['属性','V4权重','V5权重','建议基础值'],Object.keys(labels).map(k=>[labels[k],fmt(v4.weights[k]),fmt(result.weights[k]),result.values[k]]));
   const timeline=el('details');timeline.className='a877-cycle-details';timeline.append(el('summary','逐回合释放记录（30回合）'));const controls=el('div');controls.className='numactions';const list=el('div');list.className='a877-timeline';const prev=el('button','上一组'),next=el('button','下一组'),pageLabel=el('span');prev.type=next.type='button';let page=0;const rows=e.long.rows,size=5;function paint(){list.replaceChildren();const pages=Math.max(1,Math.ceil(rows.length/size));pageLabel.textContent=(page+1)+' / '+pages;prev.disabled=page===0;next.disabled=page>=pages-1;for(const r of rows.slice(page*size,(page+1)*size)){const item=el('div');item.className='a877-turn';const body=el('div');body.append(el('b',r.skill||'无主动技能'),el('p','耗魔 '+fmt(r.cost)+' · 恢复 '+fmt(r.recovery)),el('p','剩余魔力 '+fmt(r.mana)+' · 输出 '+fmt(r.damage)));item.append(el('strong','R '+r.turn),body);list.append(item)}}prev.onclick=()=>{page--;paint()};next.onclick=()=>{page++;paint()};controls.append(prev,pageLabel,next);timeline.append(controls,list);paint();report.append(timeline);
   return {...v4,...result,cycleV54:cfg,reasons:[...v4.reasons,'V5 战斗循环反馈：'+e.style+'（已按500点预算校正）']};
  }catch(err){status.textContent='V5 暂不可生成：'+err.message;return {...v4,errors:[err.message]}}
 }
 return {generate,config};
}
root.aiyerCombatWorkbenchV54={mount};
})(window);
