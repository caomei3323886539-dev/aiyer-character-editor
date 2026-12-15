/* Android mirror of the Web settlement in index.html; parity verified by the roster regression. */
window.aiyerSettlement350=Object.freeze({
 core(c,k,level,stage,rate,step){const raw=c.combat?.numericDesign?.stats?.[k]?.base;const L=Math.max(1,Math.min(90,Math.floor(Number(level)||1))),S=Math.max(0,Math.min(8,Math.floor(Number(stage)||0)));const base=Number(raw)||0,growth=window.aiyerGrowth833?window.aiyerGrowth833(c,k,L,step):step*(L-1),species=Number(window.aiyerRace881?.bonus(c,k))||0,rank=(base+growth)*(Number(rate)||0)*S/100;return {base,growth,species,rank,core:base+growth+species+rank}},
 actualCore(c,k){const x=c.combat||{},raw=x.numericDesign?.stats?.[k]?.base;const steps={hp:120,mp:120,attack:50,defense:15,speed:2};if(raw===undefined||raw===null||String(raw).trim()==='')return Number(x.baseAttributes?.[k]?.total)||0;return this.core(c,k,x.level,x.numericDesign?.previewStage,0,steps[k]).core},
 display(c,k){const x=c.combat||{},raw=x.baseAttributes?.[k]?.total??x[k];const hasCore=x.numericDesign?.stats?.[k]?.base!=null&&String(x.numericDesign.stats[k].base).trim()!=='';const core=hasCore?this.actualCore(c,k):Number(raw)||0;const total=this.base(c,k,core).total;return !hasCore&&(raw==null||String(raw).trim()==='')&&!total?'—':String(Number(total.toFixed(k==='speed'?0:2)))},
 snapshot(c){const base=Object.fromEntries(['hp','mp','attack','defense','speed'].map(k=>[k,this.display(c,k)])),advanced={};for(const k of ['critRate','critDamage','energyEfficiency','healingBonus','elementDamage','elementResistance','neutralResistance','elementPen'])advanced[k]=this.advanced(c,k,c.element).total;const skills=Array.from({length:4},(_,i)=>this.skill(c,i));return {version:'3.5.4',element:c.element||'',base,advanced,skills,otherElements:this.magic(c).elements}},
 magic(c){return window.aiyerMagicSettlement340.settle(c)},
 sources(c,k,element=c.element){
 const labels={hp:'生命',mp:'魔力',attack:'攻击',defense:'防御',speed:'速度',critRate:'暴击率',critDamage:'暴击伤害',energyEfficiency:'魔力获取效率',healingBonus:'治疗加成',elementDamage:element+'元素伤害加成',elementResistance:element+'元素抗性',neutralResistance:'无视'+element+'系抗性',elementPen:element+'元素穿透',skillLevel0:'普通攻击等级',skillLevel1:'主力技能等级',skillLevel2:'衍生技能等级',skillLevel3:'绝招等级'};
 const result={flat:0,percent:0,entries:[]},e=c.equipment||{},w=(window.AstralLoadout?window.AstralLoadout.current(e):e.exclusive)||{};
 const sources=(c.combat?.talents||[]).filter(t=>t.active===true).map(t=>['天赋',t.bonus]);
 if(w.equipped!==false)sources.push(['固有能力',w.inherentEffect],['共鸣效果',w.resonanceEffect]);
 for(const [source,raw] of sources){const str=String(raw||'').trim();if(!str||/时|后|若|每|期间|持续|触发|概率|回合|目标|敌人|低于|高于/.test(str))continue;for(const line of str.split(/[\n，,；;、]/)){const m=line.trim().match(/^(?:常驻[:：]?\s*)?(.+?)\s*[:：]?\s*\+\s*(\d+(?:\.\d+)?)\s*(%|级)?$/);if(!m||m[1].trim().replace(/[:：]$/,'')!==labels[k])continue;const unit=m[3]||'',v=Number(m[2]);if(k.startsWith('skillLevel')?(unit!=='级'||!Number.isInteger(v)):k==='elementPen'?unit!=='':!['hp','mp','attack','defense','speed'].includes(k)&&unit!=='%')continue;result[unit==='%'?'percent':'flat']+=v;result.entries.push({source,value:v,unit});}}
 return result;
 },
 contract(c,k){return Number(c.equipment?.ownerContractBonus2128?.[k])||0},

 base(c,k,core){const m=this.magic(c),e=c.equipment||{},flat=m.flat[k]||0,pct=m.percent[k]||0,w=window.AstralLoadout?window.AstralLoadout.current(e):e.exclusive,weapon=k==='attack'&&w?.equipped!==false?Number(w?.attack)||0:0,contract=this.contract(c,k),extra=this.sources(c,k),other=extra.flat+core*extra.percent/100;return {flat,pct,magic:flat+core*pct/100,weapon,contract,other,total:core+flat+core*pct/100+weapon+contract+other}},
 skill(c,i){const base=Math.max(1,Number(c.skills?.[i]?.level)||1),bonus=this.magic(c).skills['skillLevel'+i]||0,other=this.sources(c,'skillLevel'+i).flat;return {base,bonus,other,total:base+bonus+other}},
 advanced(c,k,element,talent=0){const m=this.magic(c),defaults={critRate:5,critDamage:150,energyEfficiency:100,healingBonus:0,elementDamage:15,elementResistance:15,neutralResistance:0,elementPen:0};const magic=m.elements[element]?.[k]??m.advanced[k]??0,w=window.AstralLoadout?window.AstralLoadout.current(c.equipment):c.equipment?.exclusive;const weapon=k==='elementDamage'&&element===c.element&&w?.equipped!==false&&w?.element===element?Number(w.elementDamage)||0:0;const extra=this.sources(c,k,element),other=extra.flat+extra.percent;return {base:defaults[k]||0,magic,weapon,talent:other,total:(defaults[k]||0)+magic+weapon+other}}
});
(function(){
const keys=['hp','mp','attack','defense','speed'],units=[100,100,20,300,5];
const points={'龙族':[7,3,3,7,0],'神族':[3,9,4,3,1],'魔族':[4,6,8,1,1],'天翼族':[2,3,5,2,8],'精灵族':[2,8,2,2,6],'兽族':[8,2,6,4,0],'人类族':[4,4,6,4,2]};
const neutral=[5,5,5,5,0];
function race(c){const raw=c?.characterType==='companion'?c.companionProfile472?.race:c?.race;const v=String(raw??'').normalize('NFKC').replace(/\s+/g,'').trim();const aliases={'人类':'人类族','人族':'人类族','龙':'龙族','神':'神族','魔':'魔族','天翼':'天翼族','精灵':'精灵族','兽':'兽族'};if(Object.hasOwn(points,v))return v;if(Object.hasOwn(aliases,v))return aliases[v];const match=Object.keys(points).find(k=>v.startsWith(k+'(')||v.startsWith(k+'·')||v.startsWith(k+'-'));return match||v}
function bonus(c,k){const i=keys.indexOf(k),p=Object.hasOwn(points,race(c))?points[race(c)]:neutral;return i<0?0:p[i]*units[i]}
window.aiyerRace881={race,bonus,known:c=>Object.hasOwn(points,race(c)),points,units};
})();
(function(){
function growthGain833(c,key,level,per,legacyCurve='linear'){
 const L=Math.max(1,Math.min(90,Math.floor(Number(level)||1))),d=c.combat?.numericDesign||{},p=d.growth833;
 if(p?.enabled!==true||c.characterType==='companion')return legacyCurve==='quadratic'?per*(L-1)*L/2:per*(L-1);
 const v=Number(p.coefficients?.[key]),coefficient=Number.isFinite(v)&&v>=0.5&&v<=1.5?v:1;
 const curve=p.curves?.[key],exp=curve==='early'?.8:curve==='late'?1.25:1;
 return per*89*coefficient*Math.pow((L-1)/89,exp);
}
window.aiyerGrowth833=growthGain833;
})();
