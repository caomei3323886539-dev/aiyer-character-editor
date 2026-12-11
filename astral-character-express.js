/* ACP 0.4 Express: prepare an importable single-character archive, never register it. */
(function(root,factory){
 const node=typeof module==='object'&&module.exports;
 const api=factory(node?require('./astral-character-protocol.js'):root.AstralCharacterProtocol,node?require('./astral-character-resources.js'):root.AstralCharacterResources,node?require('./astral-portrait-skills.js'):root.AstralPortraitSkills,node?require('./astral-portrait-combat.js'):root.AstralPortraitCombat);
 if(node)module.exports=api;else root.AstralCharacterExpress=api;
})(globalThis,function(P,R,S,C){
'use strict';
const VERSION='0.4.0',LIMIT=8*1024*1024,JSON_LIMIT=20*1024*1024;
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
const profile=c=>c.characterType==='companion'?c.companionProfile472:c;
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const text=x=>String(x??'').slice(0,240);
const bytesOf=x=>new TextEncoder().encode(JSON.stringify(x));
function portraitBytes(uri){
 if(typeof uri!=='string'||uri.length>Math.ceil(LIMIT/3)*4+100)throw Error('立绘需为8 MiB以内的PNG、JPEG或WebP');
 const m=uri.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
 if(!m||m[2].length%4!==0)throw Error('立绘仅接受内嵌PNG、JPEG、WebP图像');
 let a;try{a=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0))}catch{throw Error('立绘Base64无效')}
 if(a.length<12||a.length>LIMIT)throw Error('立绘大小不受支持');
 const png=a[0]===137&&a[1]===80&&a[2]===78&&a[3]===71&&a[4]===13&&a[5]===10&&a[6]===26&&a[7]===10;
 const jpg=a[0]===255&&a[1]===216&&a[2]===255;
 const webp=String.fromCharCode(...a.subarray(0,4))==='RIFF'&&String.fromCharCode(...a.subarray(8,12))==='WEBP';
 if(!(m[1]==='png'?png:m[1]==='jpeg'?jpg:webp))throw Error('立绘文件内容与格式不符');
 return {bytes:a,mime:'image/'+m[1],extension:m[1]==='jpeg'?'jpg':m[1]};
}
function dimensions(d){if(!Number.isInteger(d?.width)||!Number.isInteger(d?.height)||d.width<1||d.height<1||Math.max(d.width,d.height)>4096||d.width*d.height>12000000)throw Error('立绘尺寸需在4096像素及1200万像素以内');return {width:d.width,height:d.height}}
function audit(c,settlement){
 const p=P.inspect(c),issues=p.issues.map(i=>({...i,level:'warning'})),block=(code,path,message)=>issues.push({level:'error',code,path,message});
 const note=(code,path,message)=>issues.push({level:'warning',code,path,message});
 for(const i of p.issues)if(['LEGACY_SKILLS','SKILLS_PENDING','ELEMENT_PENDING','MISSING_COMPANION','NAME_PENDING','EXTRA_TALENTS'].includes(i.code))block(i.code,i.path,i.message);
 if(!nonempty(p.identity.race)||!nonempty(p.identity.role))note('IDENTITY_REVIEW','identity','种族或战斗定位尚未明确，请核对');
 if(p.type==='companion')block('COMPANION_SETTLEMENT_REVIEW','companionProfile472.numericDesign840','现有APB使用根级属性结算；伴生器独立数值一致性尚未验收');
 if(!settlement||typeof settlement.snapshot!=='function')throw Error('缺少正式属性结算模块');
 let snapshot=null,compiled=null;
 try{
  snapshot=settlement.snapshot(c);
  compiled=S.compile(c,snapshot);
  C.create(snapshot.base,{hp:7000,mp:100,attack:650,defense:250,speed:95},compiled);
  if(!Number.isInteger(Number(snapshot.base.speed)))block('SPEED','base.speed','速度必须为整数');
  for(const k of compiled.skills){
   if(!k.enabled)block('SKILL_DISABLED',k.slot,k.name+'：'+k.issues.join('；'));
   if(k.enabled&&k.cost>Number(snapshot.base.mp))note('COST_HIGH',k.slot,'基础魔力消耗超过满魔力，需核对减耗或数值设计');
   if(k.enabled&&k.effects.some(e=>e.stat==='speed'&&!finite(Number(snapshot.base.speed))))block('FORMULA',k.slot,'速度倍率无法计算');
  }
  // Confirmed V5 aggregate values are not proof that arbitrary written mechanisms were implemented.
  const rows=profile(c)?.skills||[];
  compiled.skills.forEach((k,i)=>{if(k.enabled&&k.source==='V5.6已确认配置'&&S.parse(rows[i]||{}).issues.length)block('V5_TEXT_REVIEW',k.slot,'已确认的V5模拟配置不能证明复杂原设已完整实装，请人工核对：'+k.name)});
  for(const s of compiled.synergy?.pending||[])block('SYNERGY_PENDING','combat',text(s));
  if(!compiled.skills.some(k=>k.enabled&&k.effects.some(e=>e.type==='damage'&&(e.value>0||e.percent>0))))note('NO_DAMAGE','skills','没有直接伤害技能；确认是否为纯支援角色');
 }catch(e){block('APB_INIT','combat','APB初始化检查失败：'+text(e.message))}
 return {identity:p.identity,type:p.type,snapshot,compiled,issues,readyForTrial:!!compiled&&!issues.some(i=>i.level==='error'),readyForRelease:false};
}
async function prepare(input,{portrait='',probe,settlement}={}){
 const decoded=P.decode(input),c=decoded.record,p=profile(c);
 if(!p)throw Error('伴生器独立资料缺失，请先完善档案');
 const source=portrait||(p.astralPortraitRemoved?'':p.portrait|| (c.characterType==='companion'?p.image||p.avatar:''));
 if(typeof probe!=='function')throw Error('需要图像解码接口');
 const raster=portraitBytes(source),dim=dimensions(await probe(source));
 // Never overwrite the original record or duplicate the full image for avatar/card crops.
 if(portrait){p.portrait=source;delete p.astralPortraitRemoved}
 else if(!p.portrait){p.portrait=source;delete p.astralPortraitRemoved}
 const pack=P.encode(c),size=bytesOf(pack).length;if(size>JSON_LIMIT)throw Error('合并后的ACP JSON超过20 MiB，请缩小图片');
 const checked=audit(c,settlement),resourceId=await R.resourceId(c.id),hash=await R.sha256(raster.bytes);
 const report={format:'astral-character-express-report',schema:1,version:VERSION,characterId:c.id,resourceId,archiveSha256:await R.sha256(bytesOf(pack)),source:decoded.source,artwork:{mime:raster.mime,size:raster.bytes.length,sha256:hash,...dim},assetMode:'standard',bindings:{standing:'embedded:portrait',avatar:'reuse:portrait',battleCard:'reuse:portrait',ultimate:'APB-default-portrait-cinematic',skills:'assets/astral-element-skill-art.json',skillFallback:['assets/interaction/combat.png','assets/interaction/skills.png'],talents:'existing-client-common-art',battleVfx:'assets/battle-vfx-v1',battleSfx:'existing-APB-SFX'},layout:{avatar:{ratio:'1:1',position:'50% 23%'},battleCard:{ratio:'9:16',position:'50% 33%'},ultimate:{ratio:'16:9',fit:'contain'}},...checked,readyForImport:true,readyForRelease:false};
 return {pack,report,portrait:source};
}
return Object.freeze({VERSION,portraitBytes,dimensions,audit,prepare});
});