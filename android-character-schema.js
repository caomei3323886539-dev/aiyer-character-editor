/* Astral Character: native editor field schema, compatible with web archive element storage. */
(()=>{'use strict';
const general=[["基础资料",[["name","姓名"],["race","种族"],["affiliation","所属"],["age","大陆龄属 / Age."],["gender","性别属性"],["profilePosition","定位",["","物理","魔法","物理+魔法"]]]],["人物形象",[["personality","性格特色","rich"],["bodyHeight","身高"],["bodyWeight","体重"],["bodyOther","其他身体信息","rich"],["appearanceBasic","基本外貌","rich"],["appearanceClothing","衣着","rich"]]],["战斗设定",[["role","战斗定位"],["weaponName","武器名"],["weaponAbility","武器能力","rich"],["weaponDescription","武器描述","rich"]]],["个人设定",[["liked","喜欢","rich"],["disliked","讨厌","rich"],["story","角色故事","rich"],["details","详细","rich"]]]],companion=[["基础资料",[["name","契约者姓名"],["race","种族"],["affiliation","所属"],["age","大陆龄属 / Age."],["gender","性别属性"],["profilePosition","定位",["","物理","魔法","物理+魔法"]]]],["人物形象",[["personality","性格特色","rich"],["height","身高"],["weight","体重"],["bodyOther","其他身体信息","rich"],["appearanceBasic","基本外貌","rich"],["clothing","衣着","rich"]]],["战斗设定",[["position","战斗定位"],["attackType","攻击属性类型",["","物理","魔法","物理/魔法"]],["combatStyle","战斗风格",["","近战","远程","近战/远程"]],["weaponName","武器名"],["weaponEffect","武器能力","rich"],["weaponDescription","武器描述","rich"]]],["个人设定",[["liked","喜欢","rich"],["disliked","讨厌","rich"],["story","角色故事","rich"],["details","详细","rich"]]]],skillFields=[["name","技能名称"],["cost","技能消耗"],["cooldown","冷却回合"],["description","技能描述","rich"],["effect","技能效果","textarea"]],templates=[{"race":"龙族","name":"生命之护佑","effect":"进入战斗的7回合内，获得基于自身生命值300%的基础防御力，期间获得10000伤害点数的免伤效果，每7回合产生一次效果。"},{"race":"神族","name":"腾发之力","effect":"当魔力值 MP 高于50%以上时，自身的元素类伤害将提升150%。"},{"race":"魔族","name":"战束","effect":"当魔力值 MP 高于50%以上时，自身的物理伤害将提升150%。"},{"race":"天翼族","name":"破皆之能","effect":"自身攻击/技能命中敌人时，能够给予这个敌人易伤状态的 buff（无视防御），易伤状态的敌人将受到额外的195%的穿透伤害。3回合后该 buff 效果移除，每5回合产生一次效果。"},{"race":"精灵族","name":"自然祝灵","effect":"当自身使用的技能为水/火/地/风/冰/雷/草任一元素属性时，技能所需的魔力值 MP 消耗和技能冷却 CD 消耗将减少50%。"},{"race":"兽族","name":"大地的孩子","effect":"当生命值 HP 低于20%时，自身攻击力将提升150%，并且每回合自动回复5%的生命值 HP，直至生命值回复至50%为止。"},{"race":"人类族","name":"精湛技艺","effect":"当自身持有单手剑/大剑/长刃武器/弓箭/魔法器任一武器进行攻击时，自身的攻击力将提高150%。"}];
const originalTemplates=JSON.stringify(templates);
function validateTemplates(j){
 if(!j||j.schema!==1||Object.keys(j).sort().join(',')!=='schema,templates'||!Array.isArray(j.templates)||j.templates.length!==templates.length)throw Error('Invalid official templates');
 const races=new Set(JSON.parse(originalTemplates).map(t=>t.race)),seen=new Set();
 for(const t of j.templates){if(!t||Object.keys(t).sort().join(',')!=='effect,name,race'||!races.has(t.race)||seen.has(t.race))throw Error('Invalid race');seen.add(t.race);for(const [k,max] of [['name',80],['effect',2000]])if(typeof t[k]!=='string'||!t[k].trim()||t[k].length>max||/[\x00-\x1f<>]/.test(t[k]))throw Error('Invalid text')}
 return j.templates.map(t=>({race:t.race,name:t.name,effect:t.effect}));
}
async function loadOfficialTemplates(){
 try{const r=await fetch('assets/astral-race-talents.json',{cache:'no-cache'});if(!r.ok)return false;const raw=await r.text();if(new TextEncoder().encode(raw).length>32768)return false;const next=validateTemplates(JSON.parse(raw));templates.splice(0,templates.length,...next);return true}catch{return false}
}
const elements=Object.freeze(['火','水','风','雷','冰','草','地','光','暗','空数']);
const copy=v=>JSON.parse(JSON.stringify(v));
const rootElementKeys=['element','elementAttribute','elementType','attribute'],companionElementKeys=['element','attribute','elementType'];
function normalizeElement(value){if(typeof value!=='string')return '';const v=value.trim().replace(/元素$/,'');return v==='木'?'草':v}
function elementFrom(obj,keys){for(const key of keys){const v=normalizeElement(obj?.[key]);if(v)return v}return ''}
function readElement(c,type){return (type==='companion'?elementFrom(c.companionProfile472,companionElementKeys):'')||elementFrom(c,rootElementKeys)}
// The web editor uses c.element as the character-wide affinity and mirrors the
// companion value. Do not change stored legacy values merely by reading a draft.
// Explicit element edits synchronize both existing representations, not other profile fields.
function writeElement(c,type,value){if(value!==''&&!elements.includes(value))throw Error('无效元素属性');c.element=value;
 for(const k of rootElementKeys.slice(1))if(Object.prototype.hasOwnProperty.call(c,k))c[k]=value;
 const cp=type==='companion'?profile(c,type):c.companionProfile472;
 if(cp&&typeof cp==='object'&&!Array.isArray(cp)){cp.element=value;for(const k of companionElementKeys.slice(1))if(Object.prototype.hasOwnProperty.call(cp,k))cp[k]=value}
}
function draft(record){if(!record||typeof record.id!=='string'||!record.id)throw Error('无效档案');return copy(record)}
function profile(c,type){if(type==='general')return c;if(type!=='companion')throw Error('无效人设类型');const x=c.companionProfile472??={};if(typeof x!=='object'||Array.isArray(x))throw Error('伴生器数据异常');if(x._isolatedProfileVersion!==1){for(const k of ['name','race','age','gender','affiliation','personality','bodyOther','appearanceBasic','liked','disliked','story','details'])if(x[k]===undefined)x[k]=String(c[k]??(k==='liked'?c.likes??'':''));x._isolatedProfileVersion=1}return x}
function fields(type){const groups=copy(type==='companion'?companion:general);groups[0][1].push(['element','元素属性','element']);groups.push([type==='companion'?'伴生魔技':'原始魔技',Array.from({length:4},(_,i)=>skillFields.map(([k,l,t])=>['skills.'+i+'.'+k,(i+1)+' · '+l,t||'text'])).flat()]);groups.push(['种族天赋',[['talentMode','编辑模式',['free','preset']],['talentPreset','选择种族天赋',['',...templates.map(t=>t.race)]],['talentName','天赋名称'],['talentEffect','天赋效果','textarea'],['talentFree','自由编辑','rich']]]);return groups}
function read(c,type,key){if(key==='element')return readElement(c,type);return key.split('.').reduce((o,k)=>o?.[k],profile(c,type))}
function set(c,type,key,value){const f=fields(type).flatMap(g=>g[1]).find(f=>f[0]===key);if(!f)throw Error('字段不允许编辑');if(typeof value!=='string')throw Error('字段值必须为字符串');if(Array.isArray(f[2])&&!f[2].includes(value))throw Error('无效选项');if(key==='element'){writeElement(c,type,value);return}const x=profile(c,type);if(key.startsWith('skills.')){const [,i,k]=key.split('.');x.skills??=[];if(!Array.isArray(x.skills))throw Error('技能数据异常');x.skills[+i]??={};x.skills[+i][k]=value}else{x[key]=value;if(key==='talentPreset'){const t=templates.find(t=>t.race===value);x.talentName=t?.name||'';x.talentEffect=t?.effect||''}}}
window.AstralCharacterSchema=Object.freeze({draft,fields,read,set,elements,templates:()=>copy(templates),loadOfficialTemplates});
if(typeof fetch==="function")loadOfficialTemplates();
})();