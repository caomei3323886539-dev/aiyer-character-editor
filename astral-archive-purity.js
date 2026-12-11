/* ACD lore projection. Does not grant game ownership. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralArchivePurity=api})(globalThis,function(){
'use strict';
const fields='id name characterType race affiliation region profilePosition role position attackType combatStyle age gender personality bodyHeight bodyWeight height weight bodyOther appearanceBasic appearanceClothing clothing liked likes disliked story details description element elementAttribute elementType attribute weaponName weaponAbility weaponEffect weaponDescription talentMode talentPreset talentName talentFree talentEffect portrait image avatar'.split(' ');
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function mergeEffect(s){const a=typeof s.description==='string'?s.description.trim():'',b=typeof s.effect==='string'?s.effect.trim():'';return a&&b&&a!==b?a+'\n'+b:b||a}
function scalar(v){return typeof v==='string'?v:typeof v==='number'&&Number.isFinite(v)?String(v):undefined}
function profile(x){const out={};for(const k of fields)if(typeof x[k]==='string')out[k]=x[k];if(obj(x._freeTalentDraft))out._freeTalentDraft={name:typeof x._freeTalentDraft.name==='string'?x._freeTalentDraft.name:'',effect:typeof x._freeTalentDraft.effect==='string'?x._freeTalentDraft.effect:''};if(Array.isArray(x.skills))out.skills=x.skills.filter(obj).map(s=>Object.fromEntries(['type','name','cost','cooldown'].filter(k=>typeof s[k]==='string'||(['cost','cooldown'].includes(k)&&scalar(s[k])!==undefined)).map(k=>[k,scalar(s[k])]).concat([['effect',mergeEffect(s)]])));return out}
function project(x){if(!obj(x)||typeof x.id!=='string'||!x.id.trim())throw Error('Invalid archive ID');const out=profile(x);if(obj(x.companionProfile472))out.companionProfile472=profile(x.companionProfile472);return out}
function prepare(raw){if(typeof raw!=='string')throw Error('Expected original JSON');const data=JSON.parse(raw);if(!obj(data)||!Array.isArray(data.list))throw Error('Invalid archive store');const list=data.list.map(project);if(new Set(list.map(x=>x.id)).size!==list.length)throw Error('Duplicate archive ID');return {backup:raw,archive:{list,active:list.some(x=>x.id===data.active)?data.active:'',schema:1}}}
return Object.freeze({project,prepare});
});
