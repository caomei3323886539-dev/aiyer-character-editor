/* ACP 0.3: file-only design exchange; no automatic library writes. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./astral-character-protocol.js'):root.AstralCharacterProtocol);if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralStudioBridge=api})(globalThis,function(P){
'use strict';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),obj=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const clone=x=>JSON.parse(JSON.stringify(x));
const stable=x=>Array.isArray(x)?x.map(stable):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const equal=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const get=(c,p)=>p.reduce((x,k)=>x?.[k],c);
const present=(c,p)=>{const parent=get(c,p.slice(0,-1));return obj(parent)&&own(parent,p.at(-1))};
const scopes=type=>[
 {id:'stats',label:'个性化数值及关联战斗配置',paths:[['combat','numericDesign'],['combat','baseAttributes'],['combat','advancedAttributes'],['combat','skills'],['combat540','skillMeta'],...(type==='companion'?[['companionProfile472','numericDesign840']]:[])]},
 {id:'skills',label:'四技能',paths:[type==='companion'?['companionProfile472','skills']:['skills']]},
 {id:'talents',label:'四项专属天赋',paths:type==='companion'?[]:[['combat','talents']]},
 {id:'weapon',label:'武器',paths:[['equipment','exclusive']]},
 {id:'contract',label:'契约物与主人加成',paths:[['equipment','contract'],['equipment','contractTypes463'],['equipment','ownerContractBonus2128']]},
 {id:'gear',label:'魔装',paths:[['equipment','magicGear']]}
 ];
function overlay(a,b){if(!obj(b))return clone(b);const out=obj(a)?clone(a):{};for(const k of Object.keys(b))out[k]=overlay(out[k],b[k]);return out}
function assign(c,p,v){let o=c;for(const k of p.slice(0,-1)){if(!obj(o[k]))o[k]={};o=o[k]}o[p.at(-1)]=overlay(o[p.at(-1)],v)}
function prepare(original,designed,{includeEquipment=true}={}){
 const a=P.decode(original).record,b=P.decode(designed).record,av=P.inspect(a),bv=P.inspect(b);
 if(a.id!==b.id||av.type!==bv.type)throw Error('原始档案与数值设计档案的ID或类型不一致');
 for(const k of ['race','element','role','position'])if(av.identity[k]!==bv.identity[k])throw Error('角色设计依据变化：'+k+'；请使用同一份原始档案重新生成');
 if([...av.issues,...bv.issues].some(x=>x.code==='LEGACY_SKILLS'))throw Error('旧技能槽须先完成迁移');
 const result=clone(a),modules=[],paths=[];
 for(const scope of scopes(av.type)){
  const changed=[];if(!includeEquipment&&['weapon','contract','gear'].includes(scope.id)){modules.push({id:scope.id,label:scope.label,changed,supported:true,skipped:true});continue}
  for(const p of scope.paths){if(!present(b,p))continue;const v=get(b,p);if(v===null||(!obj(v)&&!Array.isArray(v)))throw Error('设计模块格式无效：'+p.join('.'));
   if(p[0]==='companionProfile472'&&p.at(-1)==='skills'&&(!Array.isArray(v)||v.length!==4))throw Error('伴生器技能必须为四槽');
   if((p.length===1&&p[0]==='skills')&&(!Array.isArray(v)||v.length!==4))throw Error('通用技能必须为四槽');
   if(p.at(-1)==='talents'&&(!Array.isArray(v)||v.length>4))throw Error('天赋槽无效');
   assign(result,p,v);
   if(!equal(get(a,p),get(result,p))){changed.push(p.join('.'));paths.push(p.join('.'))}
  }
  modules.push({id:scope.id,label:scope.label,changed,supported:scope.paths.length>0});
 }
 const pack=P.encode(result);
 return {pack,modules,changedPaths:paths,identity:av.identity,issues:P.validate(result),resourceIdPending:true,readyForBattle:false};
}
return Object.freeze({prepare});
});
