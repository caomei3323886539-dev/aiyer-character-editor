/* AEL v0.1 — local reusable designs, explicit snapshot binding, same-store atomic changes. */
(function(root,factory){const node=typeof module==='object'&&module.exports;const api=factory(node?require('./astral-equipment-studio.js'):root.AstralEquipmentStudio);if(node)module.exports=api;else root.AstralEquipmentLibrary=api})(globalThis,function(E){
'use strict';
const KEY='aiyer_character_editor_v2',REG='aelLibraryV1',MAX=500,STAT=['hp','mp','attack','defense','speed'],SLOTS=['weapon','contract','gear:attack','gear:defense','gear:speed'];
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),own=(o,k)=>Object.hasOwn(o,k),clone=x=>JSON.parse(JSON.stringify(x)),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const validId=x=>typeof x==='string'&&x.length>0&&x.length<=160;
const plans=new WeakMap();
function read(raw){const d=raw===null?{list:[],active:''}:JSON.parse(raw);if(!obj(d)||!Array.isArray(d.list)||d.list.some(x=>!obj(x)||!validId(x.id))||new Set(d.list.map(x=>x.id)).size!==d.list.length)throw Error('角色库异常，禁止修改');
 if(!own(d,REG))d[REG]={schema:1,items:[],bindings:[]};const a=d[REG];if(!obj(a)||a.schema!==1||!Array.isArray(a.items)||!Array.isArray(a.bindings)||a.items.length>MAX||a.bindings.length>MAX*5)throw Error('装备库结构异常');
 a.items=a.items.map(E.validate);if(new Set(a.items.map(x=>x.id)).size!==a.items.length)throw Error('装备编号重复');
 for(const b of a.bindings){if(!obj(b)||!validId(b.characterId)||!SLOTS.includes(b.slot)||!validId(b.designId)||!Number.isInteger(b.revision)||b.revision<1||!obj(b.previous)||!obj(b.installed)||!a.items.some(x=>x.id===b.designId&&x.revision>=b.revision))throw Error('装备关联异常')}
 if(new Set(a.bindings.map(b=>JSON.stringify([b.characterId,b.slot]))).size!==a.bindings.length)throw Error('装备槽重复关联');return d}
function inspect(storage){const d=read(storage.getItem(KEY));return {items:d[REG].items,bindings:d[REG].bindings.map(b=>{const c=d.list.find(c=>c.id===b.characterId);let valid=false;try{valid=!!c&&eq(snapshot(clone(c),b.slot),b.installed)}catch{}return {...b,valid}}),characters:d.list.map(c=>({id:c.id,name:(c.characterType==='companion'?c.companionProfile472?.name:c.name)||c.name||'未命名角色'}))}}
function begin(storage){const raw=storage.getItem(KEY);return {storage,raw,d:read(raw)}}
function ticket(t,details){const r=Object.freeze(details);plans.set(r,{storage:t.storage,raw:t.raw,d:t.d});return r}
function register(storage,input){const p=E.validate(input);if(p.schema===2)throw Error('带美术的设计需先完成异步资源验证');return registerChecked(storage,p)}
async function registerVerified(storage,input,probe){return registerChecked(storage,await E.verify(input,probe))}
function registerChecked(storage,p){const t=begin(storage),a=t.d[REG],i=a.items.findIndex(x=>x.id===p.id),old=a.items[i];if(old){if(old.type!==p.type||old.type==='gear'&&old.data.slot!==p.data.slot)throw Error('禁止改变已有设计类别或魔装槽');if(p.revision===old.revision&&eq(p,old))return Object.freeze({action:'unchanged',name:p.data.name});if(p.revision<=old.revision)throw Error('请提高装备修订版本');a.items[i]=p}else{if(a.items.length>=MAX)throw Error('装备库已达到500份设计上限');a.items.push(p)}
 return ticket(t,{action:old?'update':'register',name:p.data.name,revision:p.revision})}
function slotFor(p){return p.type==='gear'?'gear:'+p.data.slot:p.type}
function eqAt(o,k,v){return eq(capture(o,k),v)}
function capture(o,k){return own(o,k)?{present:true,value:clone(o[k])}:{present:false}}
function restore(o,k,s){if(!obj(s)||typeof s.present!=='boolean')throw Error('槽位快照异常');if(s.present)o[k]=clone(s.value);else delete o[k]}
function equipment(c){if(c.equipment==null)c.equipment={};if(!obj(c.equipment))throw Error('人物装备结构异常');return c.equipment}
function gear(e){if(e.magicGear==null)e.magicGear={};if(!obj(e.magicGear))throw Error('魔装结构异常');if(e.magicGear.items==null)e.magicGear.items={};if(!obj(e.magicGear.items))throw Error('魔装槽结构异常');return e.magicGear.items}
function contractBonus(c){const e=c.equipment||{},other=e.contractTypes463?.ordinary??[];if(!Array.isArray(other))throw Error('契约物列表异常');const rows=[e.contract,...(c.characterType==='companion'?[e.contractTypes463?.companion]:[]),...other].filter(v=>v?.ownerBonus2128===true);const n=v=>{const x=Number(v??0);if(!Number.isFinite(x)||x<0||x>1e12)throw Error('契约物数值异常');return x};const b={hp:0,mp:0,attack:0,defense:0,speed:0};for(const x of rows){b.hp+=Math.round(n(x.hp)*.3);b.attack+=Math.round(Math.max(n(x.attack),n(x.magicAttack))*.3);b.defense+=Math.round(Math.max(n(x.defense),n(x.magicDefense))*.3);b.speed+=Math.round(n(x.speed)*.3)}return b}
function consistentBonus(c){const b=contractBonus(c),old=c.equipment?.ownerContractBonus2128;if(old!=null&&!obj(old))throw Error('主人加成缓存异常');for(const k of STAT)if(Number(old?.[k]??0)!==b[k])throw Error('已有契约加成与原始数据不一致，请先在原编辑器核对');return b}
function snapshot(c,slot){const e=equipment(c);if(slot==='weapon')return {item:capture(e,'exclusive')};if(slot==='contract')return {item:capture(e,'contract'),bonus:capture(e,'ownerContractBonus2128'),other:capture(e,'contractTypes463'),characterType:c.characterType==='companion'?'companion':'general'};return {item:capture(gear(e),slot.slice(5))}}
function apply(c,p){const e=equipment(c),d=clone(p.data);if(p.type==='weapon'){e.exclusive={...d,attack:String(d.attack),elementDamage:String(d.elementDamage),equipped:true,...(p.art?{artwork:p.art.original.png}: {})};return}
 if(p.type==='contract'){consistentBonus(c);const stats=E.preview(p).stats;e.contract={...d,...Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,String(v)])),ownerBonus2128:true,...(p.art?{contractArtwork2126:p.art.original.png,contractPixelArtwork:p.art.thumbnail.png}: {})};e.ownerContractBonus2128=contractBonus(c);return}
 gear(e)[d.slot]={name:d.name,mainValue:d.mainValue,equipped:true,activeSlot330:0,slots330:{0:{affixes:clone(d.affixes)}},crestAffixes300:clone(d.affixes),...(p.art?{artwork:p.art.original.png}: {})}
}
function character(t,id){const c=t.d.list.find(c=>c.id===id);if(!c)throw Error('人物不存在，请重新选择');return c}
function bind(storage,characterId,designId){const t=begin(storage),a=t.d[REG],c=character(t,characterId),p=a.items.find(x=>x.id===designId);if(!p)throw Error('装备设计不存在');const slot=slotFor(p);if(a.bindings.some(x=>x.characterId===characterId&&x.slot===slot))throw Error('该槽已有装备库关联，请先解除');const previous=snapshot(c,slot);apply(c,p);const installed=snapshot(c,slot);if(a.bindings.length>=MAX*5)throw Error('装备关联数量已达到上限');a.bindings.push({characterId,slot,designId,revision:p.revision,previous,installed});return ticket(t,{action:'bind',characterId,slot,name:p.data.name,revision:p.revision,replaces:previous.item.present})}
function restoreBinding(c,b){const e=equipment(c),slot=b.slot;if(slot==='weapon')restore(e,'exclusive',b.previous.item);else if(slot==='contract'){restore(e,'contract',b.previous.item);restore(e,'ownerContractBonus2128',b.previous.bonus)}else restore(gear(e),slot.slice(5),b.previous.item)}
function change(storage,characterId,designId){const t=begin(storage),a=t.d[REG],c=character(t,characterId),p=a.items.find(x=>x.id===designId);if(!p)throw Error('装备设计不存在');const slot=slotFor(p),i=a.bindings.findIndex(b=>b.characterId===characterId&&b.slot===slot),old=a.bindings[i];let previous;
 if(old){if(!eq(snapshot(c,slot),old.installed))throw Error('当前装备已被修改，请先清理失效关联');if(old.designId===p.id&&old.revision===p.revision)return Object.freeze({action:'unchanged',name:p.data.name});restoreBinding(c,old);previous=old.previous}
 else {if(a.bindings.length>=MAX*5)throw Error('装备关联数量已达到上限');previous=snapshot(c,slot)}
 apply(c,p);const b={characterId,slot,designId,revision:p.revision,previous,installed:snapshot(c,slot)};if(old)a.bindings[i]=b;else a.bindings.push(b);
 return ticket(t,{action:old?'replace':'bind',characterId,slot,name:p.data.name,revision:p.revision,previousRevision:old?.revision??null,replaces:!!old||previous.item.present})
}
function compare(r,settlement){const p=plans.get(r);if(!p||!r.characterId||!['bind','replace','unbind'].includes(r.action))throw Error('没有可比较的装备配置');if(p.storage.getItem(KEY)!==p.raw)throw Error('档案已变化，请重新预览');if(typeof settlement?.snapshot!=='function')throw Error('统一结算中心不可用');const before=read(p.raw).list.find(c=>c.id===r.characterId),after=p.d.list.find(c=>c.id===r.characterId);if(!before||!after)throw Error('人物不存在');const a=settlement.snapshot(clone(before)),b=settlement.snapshot(clone(after));
 const n=x=>x!==null&&x!==undefined&&String(x).trim()!==''&&Number.isFinite(Number(x))?Number(x):null;
 const row=(group,key,x,y)=>{const from=n(x),to=n(y);return {group,key,from,to,delta:from===null||to===null?null:Number((to-from).toFixed(6))}};
 return {element:b.element,rows:[...STAT.map(k=>row('base',k,a.base[k],b.base[k])),...Object.keys(b.advanced).map(k=>row('advanced',k,a.advanced[k],b.advanced[k])),...b.skills.map((v,i)=>row('skills','skillLevel'+i,a.skills[i]?.total,v.total))],note:'静态统一结算，不含条件触发或战斗循环变化。'}
}
function unbind(storage,characterId,slot){const t=begin(storage),a=t.d[REG],c=character(t,characterId),i=a.bindings.findIndex(x=>x.characterId===characterId&&x.slot===slot);if(i<0)throw Error('没有对应装备关联');const b=a.bindings[i];if(!eq(snapshot(c,slot),b.installed))throw Error('装备或关联数值已被修改，禁止自动恢复；可解除失效关联并保留当前人物数据');
 restoreBinding(c,b);
 a.bindings.splice(i,1);return ticket(t,{action:'unbind',characterId,slot})}
function forgetStale(storage,characterId,slot){const t=begin(storage),a=t.d[REG],i=a.bindings.findIndex(x=>x.characterId===characterId&&x.slot===slot);if(i<0)throw Error('没有关联');const c=t.d.list.find(x=>x.id===characterId);if(c&&eq(snapshot(clone(c),slot),a.bindings[i].installed))throw Error('关联仍有效，请正常解除');a.bindings.splice(i,1);return ticket(t,{action:'forget',characterId,slot})}
function commit(r){const p=plans.get(r);if(!p)throw Error('操作未经预览或已完成');if(p.storage.getItem(KEY)!==p.raw)throw Error('确认期间档案发生变化，请重试');p.storage.setItem(KEY,JSON.stringify(p.d));plans.delete(r);return {action:r.action}}
return Object.freeze({KEY,inspect,register,registerVerified,bind,change,compare,unbind,forgetStale,commit});
});