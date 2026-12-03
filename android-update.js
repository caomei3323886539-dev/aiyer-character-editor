(()=>{const bridge=window.AstralUpdater;if(!bridge)return;
const style=document.createElement('style');style.textContent=`
#astralUpdate{border:0;padding:0;width:min(68vw,620px);max-height:88dvh;background:#f8fcff;color:#244969;border-radius:12px;box-shadow:0 12px 48px #163b6655;font:inherit;overflow:auto;z-index:99999}
#astralUpdate::backdrop{background:#17355066;backdrop-filter:blur(3px)}
#astralUpdate header{padding:12px 24px;background:#e3f2ff;border-bottom:2px solid #70b9ec;display:flex;align-items:center;gap:12px}
#astralUpdate header b{font-size:clamp(16px,3.5dvh,25px);color:#286b9d}
#astralUpdate header small{margin-left:auto;color:#4a7798;letter-spacing:2px}
#astralUpdate section{padding:12px 24px}
#astralUpdate h2{margin:0 0 8px;font-size:clamp(18px,4.5dvh,28px)}
#astralUpdate p{margin:6px 0;font-size:clamp(12px,3.5dvh,18px)}
#astralUpdate .notes{white-space:pre-wrap;max-height:24dvh;overflow:auto;background:#eaf4fc;padding:10px;border-radius:6px}
#astralUpdate footer{display:flex;justify-content:center;gap:16px;padding:8px 24px 16px}
#astralUpdate button{min-height:44px;min-width:120px;border:1px solid #9ac4e5;border-radius:6px;background:#fff;color:#285b85;font:inherit;font-weight:bold;padding:8px 20px}
#astralUpdate button.primary{background:#398ed0;color:white;border-color:#398ed0}
#astralUpdate progress{width:100%;height:8px;accent-color:#4aa7e6}
#astralUpdateCheck{position:absolute;right:3%;bottom:15%;z-index:8;background:#edf8ffe8;color:#285b85;border:1px solid #9ac4e5;border-radius:6px;padding:8px 16px;min-height:44px;font:inherit}
`;document.head.append(style);
const d=document.createElement('dialog');d.id='astralUpdate';d.innerHTML='<header><b>✦ 星界更新</b><small>ASTRAL UPDATE</small></header><section><h2></h2><p class="version"></p><p class="notes"></p><progress max="100" value="0" hidden></progress><p class="detail"></p></section><footer></footer>';document.body.append(d);
const q=s=>d.querySelector(s),footer=q('footer');let state='idle',ready=false,checking=false,auto=false;const enter=()=>document.getElementById('launchEnter');const lock=v=>{if(enter()&&document.getElementById('launchTitle')?.dataset.phase==='ready')enter().disabled=v};const close=()=>{if(d.open)d.close();lock(false)};function button(label,fn,primary=false){const b=document.createElement('button');b.textContent=label;if(primary)b.className='primary';b.onclick=fn;footer.append(b)}
function show(title,version='',notes='',detail='',progress=null){q('h2').textContent=title;q('.version').textContent=version;q('.notes').textContent=notes;q('.notes').hidden=!notes;q('.detail').textContent=detail;q('progress').hidden=progress===null;q('progress').value=progress??0;footer.replaceChildren();if(!d.open)d.showModal();lock(true)}
const mb=n=>(Number(n||0)/1e6).toFixed(1);
function receive(x){state=x.state;switch(state){case 'checking':checking=true;lock(true);if(!auto)show('正在检查版本');break;case 'offer':checking=false;show('发现新版本','v'+x.current+'  →  v'+x.version,x.notes,'更新包大小 · '+mb(x.size)+' MB');button('稍后更新',()=>bridge.dismiss());button('立即更新',()=>bridge.accept(),true);break;case 'connecting':show('正在连接下载服务器','','','第 '+(x.attempt||1)+' 次连接 · 已缓存 '+mb(x.bytes)+' MB',0);button('取消下载',()=>bridge.cancel());break;case 'retrying':show('正在重新连接','','','即将进行第 '+x.attempt+' 次尝试 · 已缓存 '+mb(x.bytes)+' MB');button('取消下载',()=>bridge.cancel());break;case 'cancelling':show('正在停止下载','','','已下载数据将保留');break;case 'download':show('正在下载更新','', '',mb(x.bytes)+' / '+mb(x.size)+' MB  ·  '+Number(x.speed||0).toFixed(2)+' MB/s  ·  '+x.percent+'%',x.percent);button('取消下载',()=>bridge.cancel());break;case 'verify':show('正在校验更新包','','','正在验证文件及签名',100);break;case 'install':show('准备安装','','','即将打开 Android 安装器',100);break;case 'permission':show('安装授权','','请允许星界档案安装未知来源应用，返回后继续安装。');button('稍后',()=>bridge.dismiss());button('前往授权',()=>bridge.authorize(),true);break;case 'error':checking=false;if(x.manual){show('更新未完成','','',x.message);button('关闭',close);button('重试',()=>{auto=false;bridge.check()},true)}else close();break;case 'current':checking=false;if(x.manual){show('已是最新版本');button('确定',close,true)}else close();break;default:checking=false;close()}}
function back(){if(!d.open)return false;if(['offer','permission'].includes(state))bridge.dismiss();else if(!['connecting','retrying','cancelling','download','verify','install','checking'].includes(state))close();return true}
d.addEventListener('cancel',e=>{e.preventDefault();back()});
window.AstralUpdateUI={receive,back,start(){if(ready)return;ready=true;const title=document.getElementById('launchTitle');const b=document.createElement('button');b.id='astralUpdateCheck';b.textContent='检查更新';b.onclick=()=>{auto=false;bridge.check()};title?.append(b);auto=true;lock(true);bridge.autoCheck();},manual(){auto=false;bridge.check()}};
})();