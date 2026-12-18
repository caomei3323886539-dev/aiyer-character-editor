/* APB 0.5: pure element/crit rules. All percentages are percentage points. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralPortraitElements=api})(globalThis,function(){
'use strict';
const ELEMENTS=Object.freeze(['火','水','风','雷','冰','草','地','光','暗','空数']);
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const num=(v,f=0)=>typeof v==='number'&&Number.isFinite(v)?v:f;
function element(v){const k=String(v??'').trim().replace(/元素$/,'');return k==='木'?'草':ELEMENTS.includes(k)?k:''}
function normalize(m){if(!m)return null;const table={};for(const e of ELEMENTS){const x=m.elements?.[e]||{};table[e]={elementDamage:clamp(num(x.elementDamage),-100,10000),elementResistance:clamp(num(x.elementResistance),-100,100),elementPen:clamp(num(x.elementPen),0,1e9),neutralResistance:clamp(num(x.neutralResistance),0,100)}}return {element:element(m.element),defaultElement:m.defaultElement===true,critRate:clamp(num(m.critRate),0,100),critDamage:clamp(num(m.critDamage,150),100,10000),elements:table}}
function archive(c,snapshot,settlement){const own=element(c?.characterType==='companion'?c.companionProfile472?.element||c.element:c?.element||c?.attribute),model={...c,element:own},adv=snapshot?.advanced||{},elements={};for(const e of ELEMENTS){const x={};for(const k of ['elementDamage','elementResistance','elementPen','neutralResistance']){if(settlement?.advanced){const a=settlement.advanced(model,k,e);x[k]=num(a.total)-(e!==own&&(k==='elementDamage'||k==='elementResistance')?num(a.base):0)}else{x[k]=e===own?num(adv[k]):num(snapshot?.otherElements?.[e]?.[k])}}elements[e]=x}return normalize({element:own,critRate:adv.critRate,critDamage:adv.critDamage,elements})}
function encounter(e,resistance=[]){const elements={};for(const pair of Array.isArray(resistance)?resistance:[]){if(!Array.isArray(pair))continue;const k=element(pair[0]);if(k&&Number.isFinite(pair[1]))elements[k]={elementResistance:pair[1]}}return normalize({element:e,defaultElement:true,critRate:0,elements})}
function seed(v=0x5a17c9e3){return (Number(v)>>>0)||0x5a17c9e3}
function random(v){let x=seed(v);x^=x<<13;x^=x>>>17;x^=x<<5;return {seed:x>>>0,roll:(x>>>0)/4294967296}}
function settle(raw,defense,attacker,target,kind,oldSeed){
 const a=attacker||{},b=target||{},e=kind==='innate'?element(a.element):element(kind),x=a.elements?.[e]||{},r=b.elements?.[e]||{};
 const bonus=e?num(x.elementDamage):0,res=e?clamp(num(r.elementResistance),-100,100):0,ignore=e?clamp(num(x.neutralResistance),0,100):0,pen=e?Math.max(0,num(x.elementPen)):0;
 // Penetration is a rating, not a percent. Neither penetration mechanism deepens negative resistance.
 const effectiveRes=res>0?res*(1-ignore/100)*1000/(1000+pen):res;
 let nextSeed=seed(oldSeed),crit=false;
 if(raw>0&&num(a.critRate)>0){const q=random(nextSeed);nextSeed=q.seed;crit=q.roll<clamp(a.critRate,0,100)/100}
 const critMult=crit?Math.max(1,num(a.critDamage,150)/100):1;
 const amount=Math.max(0,raw)*1000/(1000+Math.max(0,defense))*Math.max(0,1+bonus/100)*Math.max(0,1-effectiveRes/100)*critMult;
 return {hit:amount>0?Math.max(1,Math.round(amount)):0,seed:nextSeed,element:e,bonus,resistance:res,effectiveResistance:effectiveRes,ignore,penetration:pen,critical:crit,critMultiplier:critMult};
}
return Object.freeze({ELEMENTS,element,normalize,archive,encounter,seed,random,settle});
});

