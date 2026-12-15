/* AEL 0.4: independent generator, extracted legacy weapon formula. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./astral-equipment-studio.js'):root.AstralEquipmentStudio);if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralEquipmentGenerator=api})(globalThis,function(E){
'use strict';
const weaponTypeOptions={'巨剑':'重型','巨斧':'重型','战锤':'重型','巨镰':'重型','重炮':'重型','盾牌':'防御','法杖':'元素专精','魔导书':'元素专精','法球':'元素专精','双刃':'迅捷','匕首':'迅捷','短剑':'迅捷','长弓':'远程','弩':'远程','枪械':'远程','长枪':'长柄','长镰':'长柄','戟':'长柄','单手剑':'均衡','刀':'均衡','其他':'通用'};const weaponRoles=['输出','坦克','辅助','治疗','召唤'];
function weaponGrowth(x,level,stars,element){
const l=Math.max(1,Math.min(90,Math.floor(Number(level)||1))),s=Math.max(1,Math.min(5,Math.floor(Number(stars)||1)));
const lore=[x.name,x.effect,x.description].map(v=>String(v||'')).join(' ');
const types=[['重型',/巨剑|大剑|双手剑|巨斧|战锤|重炮|巨镰|重型/,1.18,.88],['防御',/重盾|盾牌|盾/, .82,1.03],['元素专精',/法杖|魔导书|法典|魔杖|法球|元素核心/, .88,1.20],['迅捷',/双刃|匕首|短剑|双刀/, .94,1.08],['远程',/长弓|弓|弩|枪械|炮/,1.06,.96],['长柄',/长枪|长矛|长镰|镰|戟/,1.10,.94],['均衡',/剑|刀/,1,1]];
const t=(x.weaponType&&Object.hasOwn(weaponTypeOptions,x.weaponType)?types.find(v=>v[0]===weaponTypeOptions[x.weaponType]):types.find(v=>v[1].test(lore)))||['通用',null,1,1];
const elemental=/元素专精|元素共鸣|元素增幅|魔力凝聚|元素转化/.test(lore),physical=/物理专精|重击|破甲|纯物理/.test(lore);
const bias=elemental&&!physical?-.07:physical&&!elemental?.07:0;
const role=x.position==='坦克'?80:['辅助','治疗','召唤'].includes(x.position)?90:120;
const advance=Math.min(8,Math.floor((l-1)/10)),growth=1+(l-1)*.022+advance*.035;
const elementWeight=({'火':1.02,'水':1,'风':1,'雷':1.02,'冰':1,'草':1,'地':.98,'光':1,'暗':1.02,'空数':1.04})[element]||1;
return {attack:Math.round(role*(.6+.1*s)*growth*(t[2]+bias)),damage:Math.round((3+s+(l-1)*.09+advance*.13)*(t[3]-bias)*elementWeight*10)/10,level:l,stars:s,profile:t[0],advance};
}
function weaponDraft(x,level,stars,element){
const g=weaponGrowth(x,level,stars,element),{attack,damage,level:l,stars:s}=g;
const lore=String(x.name||'')+' '+String(x.effect||'')+' '+String(x.description||''),skillText=String(x.skillText||''),power=5+s,burst=power+4;
const families=[
['时序',/时间|时空|回溯|停滞|时序|加速/,'时序折返','释放主力技能后，若该技能剩余冷却至少2回合，使其剩余冷却减少1回合。每3回合最多触发一次。'],
['魔力',/魔力|充能|汲取|吸收|回能/,'灵源回流','累计消耗达到自身最大魔力的30%时，恢复最大魔力的'+power+'%。每3回合最多触发一次。'],
['护盾',/护盾|屏障|结界|守护|盾/,'晶壁守御','受到伤害后获得相当于自身最大生命'+power+'%的护盾，持续2回合。每3回合最多触发一次。'],
['治疗',/治疗|治愈|疗愈|恢复生命|生命恢复/,'灵辉复苏','释放治疗技能时，治疗量提高'+burst+'%。每2回合最多触发一次。'],
['召唤',/召唤|使魔|傀儡|召灵/,'灵契降临','召唤物首次造成伤害时，该次伤害提高'+burst+'%。每3回合最多触发一次。'],
['连击',/连击|追击|多段|双刃|连续攻击/,'流星叠击','同一回合第二次及之后造成的直接伤害提高'+power+'%，每回合最多强化2次。'],
['穿刺',/贯穿|穿刺|破甲|长枪|箭|弓/,'贯星破阵','对生命高于70%的目标造成直接伤害时，该次伤害提高'+burst+'%。每2回合最多触发一次。'],
['裁断',/斩击|裁断|巨镰|长镰|镰|剑|刃/,'星锋裁断','对生命低于40%的目标造成直接伤害时，该次伤害提高'+burst+'%。每2回合最多触发一次。'],
['控制',/冻结|束缚|眩晕|禁锢|减速/,'凝域封锁','对处于控制状态的目标造成'+element+'属性伤害时，该次伤害提高'+burst+'%。每2回合最多触发一次。'],
['爆发',/爆发|爆炸|毁灭|炮|蓄力/,'星核迸裂','释放绝招造成的首次直接伤害提高'+burst+'%。每3回合最多触发一次。']];
const ranked=families.map((f,i)=>({f,i,score:(f[1].test(String(x.effect||''))?6:0)+(f[1].test(String(x.description||''))?3:0)+(f[1].test(String(x.name||''))?2:0)+(f[1].test(String(x.weaponType||''))?2:0)})).sort((a,b)=>b.score-a.score||a.i-b.i);const chosen=ranked[0].score?ranked[0].f:null;
const motif=({'火':'炎辉','水':'澜影','风':'风迹','雷':'雷鸣','冰':'霜晶','草':'翠芽','地':'岩心','光':'圣辉','暗':'月影','空数':'虚星'}[element]||'星辉');
const inherentName=chosen?chosen[2]:motif+'刻印',inherentEffect=chosen?chosen[3]:'使用此武器造成'+element+'属性伤害时，伤害提高'+power+'%。';
let role=x.position||'',resonanceName=motif+'回响',resonance='';
if(role==='治疗'){resonanceName=motif+'愈歌';resonance='释放治疗技能后，下一次治疗量提高'+power+'%，持续2回合。'}
else if(role==='坦克'){resonanceName=motif+'坚守';resonance='受到伤害后，下一次受到的伤害降低'+power+'%，持续2回合。'}
else if(role==='召唤'){resonanceName=motif+'灵契';resonance='释放召唤技能后，召唤物造成的伤害提高'+power+'%，持续2回合。'}
else if(role==='辅助'){resonanceName=motif+'协律';resonance='释放辅助技能后，自身恢复最大魔力的'+power+'%。'}
else if(/追击|连击|多段/.test(skillText)){resonanceName=motif+'连奏';resonance='同一回合第二次造成直接伤害时，该次伤害提高'+power+'%。'}
else if(/魔力|充能|回能/.test(skillText)&&chosen?.[0]!=='魔力'){resonanceName=motif+'归源';resonance='释放主力技能后恢复最大魔力的'+power+'%。'}
else{resonanceName=motif+'终章';resonance='释放绝招后，下一次主力技能伤害提高'+power+'%，持续2回合。'}
return {attack,element,elementDamage:damage,level:l,stars:s,weaponType:x.weaponType||'',generationRole:x.position||'',inherentName,inherentEffect,resonanceName,resonanceEffect:'持有者元素为'+element+'时激活。'+resonance+'每3回合最多触发一次。'}
}

const clone=x=>JSON.parse(JSON.stringify(x));
function rand(rng){const n=rng();if(!Number.isFinite(n)||n<0||n>=1)throw Error('随机源无效');return n}
function weaponGenerate(input,{level=90,stars=5,effect='',description='',skillText=''}={}){
 const p=E.validate(input),d=p.data;if(p.type!=='weapon'||!Number.isInteger(level)||level<1||level>90||!Number.isInteger(stars)||stars<1||stars>5||[effect,description,skillText].some(s=>typeof s!=='string'||s.length>3000))throw Error('武器生成参数无效');
 const x={name:d.name,weaponType:d.generationWeaponType,position:d.generationRole,effect,description,skillText},g=weaponDraft(x,level,stars,d.element);
 for(const k of ['attack','elementDamage','inherentName','inherentEffect','resonanceName','resonanceEffect'])d[k]=g[k];
 return {design:E.validate(p),note:'沿用现有武器公式；能力草案需APB验证。等级星级仅为本次生成参数。'}
}
function contractGenerate(input,{resetSpecies=false,newMark=false,randomSource=Math.random}={}){
 const p=E.validate(input);if(p.type!=='contract')throw Error('需要契约物设计');
 if(resetSpecies)p.data.initialSpeciesStats296=E.initial(p.data.speciesProfile298);
 if(newMark)p.data.individualSeed294=Math.floor(rand(randomSource)*10000);
 return {design:E.validate(p),preview:E.preview(p),note:'沿用现有六维公式；未绑定主人。'}
}
const basePool=[['attack',120,''],['critRate',7.5,'%'],['critDamage',24,'%'],['defense',85,''],['hp',360,''],['healingBonus',15,'%'],['speed',18,''],['mp',240,''],['energyEfficiency',15,'%']];
const favored={输出:['attack','critRate','critDamage','elementDamage','elementPen','neutralResistance'],坦克:['hp','defense','elementResistance'],治疗:['healingBonus','mp','energyEfficiency'],辅助:['speed','mp','energyEfficiency'],召唤:['mp','energyEfficiency','attack']};
const budgets={base:30,advanced:30,element:30,skill:10},factors=[.4,.55,.7,.85,1],identity=a=>a.key+'|'+(a.element||'');
function pool(){const a=basePool.map(([key,max,unit])=>({key,max,unit,element:''}));for(const element of E.ELEMENTS)for(const [key,max,unit] of [['elementDamage',12,'%'],['elementResistance',12,'%'],['elementPen',110,''],['neutralResistance',12,'%']])a.push({key,max,unit,element});for(let i=0;i<4;i++)a.push({key:'skillLevel'+i,max:1,unit:'级',element:''});return a}
const category=a=>a.element?'element':a.key.startsWith('skillLevel')?'skill':['hp','mp','attack','defense','speed'].includes(a.key)?'base':'advanced';
function gearGenerate(input,{role='',locked=[],randomSource=Math.random}={}){
 const p=clone(input);if(p.type!=='gear'||!Array.isArray(p.data?.affixes)||p.data.affixes.length!==3)throw Error('需要三槽魔装设计');
 if(role!==''&&!E.ROLES.includes(role))throw Error('未知定位');
 if(!Array.isArray(locked)||locked.length>2||new Set(locked).size!==locked.length||locked.some(i=>!Number.isInteger(i)||i<0||i>2))throw Error('最多锁定两条不同词条');
 p.data.affixes=reroll(p.data.affixes,locked,role,randomSource);
 return {design:E.validate(p),locked:[...locked],note:'沿用原重铸分类权重与品质倍率；技能固定+1级；锁定词条不变，主属性不变。'}
}
function reroll(affixes,locked,role,randomSource=Math.random){
 if(!Array.isArray(affixes)||affixes.length<1||affixes.length>4||locked.length>2||locked.length>=affixes.length||new Set(locked).size!==locked.length||locked.some(i=>!Number.isInteger(i)||!affixes[i]))throw Error('请检查锁定词条');
 const keep=new Map(locked.map(i=>[i,affixes[i]])),all=pool();
 for(const a of keep.values())if(!a||!all.some(x=>identity(x)===identity(a)))throw Error('锁定词条无效');
 if(new Set([...keep.values()].map(identity)).size!==keep.size)throw Error('锁定词条重复');
 const available=all.filter(x=>![...keep.values()].some(a=>identity(a)===identity(x))),rows=[];
 for(let i=0;i<affixes.length;i++){if(keep.has(i)){rows.push(clone(keep.get(i)));continue}
 const raw=available.map(a=>(favored[role]||[]).includes(a.key)?3:1),sums={};available.forEach((a,n)=>{const k=category(a);sums[k]=(sums[k]||0)+raw[n]});const weights=available.map((a,n)=>budgets[category(a)]*raw[n]/sums[category(a)]);
 let r=rand(randomSource)*weights.reduce((a,b)=>a+b,0),j=0;while(j<weights.length-1&&r>=weights[j]){r-=weights[j];j++}
 const {key,max,unit,element}=available.splice(j,1)[0],roll=rand(randomSource),quality=roll<.15?0:roll<.40?1:roll<.70?2:roll<.90?3:4;
 const value=unit==='级'?1:unit==='%'?Math.round(max*factors[quality]*10)/10:Math.max(1,Math.round(max*factors[quality]));rows.push({key,value,unit,element,quality})}
 return rows
}
return Object.freeze({weaponGenerate,contractGenerate,gearGenerate,pool,reroll});
});