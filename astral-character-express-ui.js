(()=>{'use strict';
const $=id=>document.getElementById(id),X=window.AstralCharacterExpress,D=window.AstralCharacterDeployer;let rev=0,prepared=null;
function reset(){rev++;prepared=null;$('package').disabled=true;$('result').hidden=true;document.querySelectorAll('.express-preview img').forEach(i=>i.removeAttribute('src'));$('check').disabled=!$('archive').files[0];$('status').textContent='请选择档案后执行自动预检。'}
for(const id of ['archive','portrait'])$(id).onchange=reset;
function imageFile(f){if(!f)return Promise.resolve('');if(f.size>8*1024*1024||!['image/png','image/jpeg','image/webp'].includes(f.type))throw Error('请选择8 MiB以内的PNG、JPEG、WebP');return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('立绘读取失败'));r.readAsDataURL(f)})}
async function probe(src){const im=new Image();im.src=src;await im.decode();return {width:im.naturalWidth,height:im.naturalHeight}}
function row(title,detail){const e=document.createElement('div'),h=document.createElement('strong'),p=document.createElement('p');h.textContent=title;p.textContent=detail;e.append(h,p);return e}
$('check').onclick=async()=>{const token=++rev,archive=$('archive').files[0],portrait=$('portrait').files[0];prepared=null;$('package').disabled=true;$('result').hidden=true;$('check').disabled=true;$('status').textContent='正在读取并预检本地档案…';try{
 if(!archive||archive.size>20*1024*1024)throw Error('请选择20 MiB以内的单角色JSON');
 const [raw,src]=await Promise.all([archive.text(),imageFile(portrait)]);
 const r=await X.prepare(JSON.parse(raw),{portrait:src,probe,settlement:window.aiyerSettlement350});if(token!==rev)return;prepared=r;
 const q=r.report;$('package').disabled=!q.readyForTrial;$('identity').textContent=[q.identity.name,q.identity.race,q.identity.element,q.identity.role,q.artwork.width+'×'+q.artwork.height].filter(Boolean).join(' · ');
 document.querySelectorAll('.express-preview img').forEach(i=>i.src=r.portrait);
 const labels={hp:'生命',mp:'魔力',attack:'攻击',defense:'防御',speed:'速度'};
 $('stats').replaceChildren(...Object.entries(q.snapshot?.base||{}).map(([k,v])=>row(labels[k]||k,String(v))));
 $('skills').replaceChildren(...(q.compiled?.skills||[]).map(k=>row(k.slot+' · '+k.name,k.enabled?'可编译 · '+k.cost+' MP · 冷却 '+k.cooldown+' 行动\n'+JSON.stringify(k.effects):'阻断：'+k.issues.join('；'))));
 $('issues').replaceChildren(...q.issues.map(i=>row(i.level==='error'?'需修复 · '+i.path:'待核对 · '+i.path,i.message)));
 $('verdict').textContent=q.readyForTrial?'基础战斗预检通过，可导入后进行实战验收。':'尚有战斗阻断项；可导出草稿，不标记为可发行。';
 $('status').textContent='已完成本地准备 · '+(q.readyForTrial?'基础预检通过':'需要完善');$('result').hidden=false;
 }catch(e){if(token===rev)$('status').textContent='预检失败：'+e.message}finally{if(token===rev)$('check').disabled=!$('archive').files[0]}};
function download(name,data){const b=new Blob([JSON.stringify(data)],{type:'application/json'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)}
$('export').onclick=()=>{if(prepared)download('ACP_Express_'+Date.now()+'.json',prepared.pack)};
$('report').onclick=()=>{if(prepared)download('ACP_Preflight_'+Date.now()+'.json',prepared.report)};
$('package').onclick=async()=>{const p=prepared,token=rev;if(!p?.report.readyForTrial)return;$('package').disabled=true;try{const pkg=await D.create(p.pack,Number($('revision').value),{probe,settlement:window.aiyerSettlement350});if(token!==rev)return;download('ACP_'+pkg.manifest.resourceId.slice(0,14)+'_r'+pkg.manifest.revision+'.acp.json',pkg);$('status').textContent='已提交实装包下载。请在Android角色编辑中导入并确认实装。'}catch(e){if(token===rev)$('status').textContent='实装包生成失败：'+e.message}finally{if(token===rev)$('package').disabled=!prepared?.report.readyForTrial}};
reset()})();