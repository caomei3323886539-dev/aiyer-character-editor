/* Build announcement entries from the native updater's accepted remote metadata.
   Local history is display-only. It never authorizes an update or resource swap. */
(() => {
 'use strict';
 const safeInt=x=>Number.isSafeInteger(x)&&x>0;
 const build=(version,code)=>/^\d+\.\d+\.\d+$/.test(version)&&safeInt(code)?version+'.'+code:'';
 const moduleNames={art:'原画',ui:'界面',motion:'动画',audio:'音频',element:'元素',world:'世界',config:'配置',data:'内容'};
 const modulePrefixes={art:'A',ui:'U',motion:'M',audio:'B',element:'E',world:'W',config:'C',data:'D'};
 function note(kind,x,date,clientCode){
  if(!x||typeof x!=='object'||!/^\d{4}\.\d{2}\.\d{2}$/.test(date))return null;
  if(kind==='client'){
   const v=build(x.version,x.code);if(!v)return null;
   return {id:'official-client-'+x.code,category:'更新公告',date,title:'客户端更新 '+v,summary:'正式客户端版本',content:(typeof x.notes==='string'&&x.notes.trim()?x.notes.trim().slice(0,4000):'正式客户端版本更新。'),live:true};
  }
  if(kind==='resource'&&safeInt(x.version)&&safeInt(clientCode)){
   const v='R'+String(x.version).padStart(4,'0');
   const modules=Object.keys(moduleNames).flatMap(k=>safeInt(x.modules?.[k]?.version)?[moduleNames[k]+' '+modulePrefixes[k]+String(x.modules[k].version).padStart(4,'0')]:[]);
   return {id:'official-resource-'+clientCode+'-'+x.version,category:'更新公告',date,title:'独立资源更新 '+v,summary:'已验证签名的资源版本',
    content:'资源版本 '+v+' 已可检查。可以在标题菜单选择「资源更新」，无需重新安装客户端。'+(modules.length?'\n\n模块版本：'+modules.join(' · '):''),live:true};
  }
  return null;
 }
 function merge(config,history){
  const all=new Map();
  for(const n of [...config,...history])if(n&&typeof n.id==='string'&&!all.has(n.id))all.set(n.id,n);
  return [...all.values()].sort((a,b)=>String(b.date).localeCompare(String(a.date))||Number(!!b.live)-Number(!!a.live));
 }
 const api=Object.freeze({build,note,merge});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else window.AstralReleaseNews=api;
})();
