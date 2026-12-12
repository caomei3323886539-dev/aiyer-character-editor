/* Reference 98331: each feature still uses real routing and independent art. */
(()=>{
 'use strict';
 const lobby=document.getElementById('lobby'),nav=document.getElementById('nav'),top=lobby.querySelector('.top');
 const base='assets/lobby-suntrack/',navArt='assets/lobby-startrack-nav/';
 const navIcons={'角色':'01-character','背包':'02-backpack','武器系统':'03-weapon','契约物':'04-contract','招募':'05-recruit'};
 lobby.classList.add('four-lobby');
 lobby.append(nav);
 function pic(parent,src){const im=new Image();im.alt='';im.draggable=false;im.src=src;parent.prepend(im);return im}
 function make(parent,label,fn,cls,art){
  const b=document.createElement('button');b.type='button';b.className=cls;b.setAttribute('aria-label',label);b.onclick=fn;
  if(art)pic(b,art);parent.append(b);return b
 }
 const hiddenHome=nav.querySelector('[data-section="星辉大厅"]');if(hiddenHome)hiddenHome.hidden=true;
 for(const b of nav.querySelectorAll('[data-section]')){const icon=navIcons[b.dataset.section];if(icon){b.classList.add('four-nav-item');pic(b,navArt+icon+'.png')}}
 const terminal=document.getElementById('terminalOpen');terminal.classList.add('four-nav-item');pic(terminal,navArt+'06-u-terminal.png');
 const edit=make(nav,'角色编辑',()=>openWorkspace('角色编辑'),'four-lobby-edit four-nav-item',navArt+'07-character-editor.png');edit.append('角色编辑');
 nav.append(terminal); // Keep DOM, keyboard focus, art, and action in the same order.
 const tools=document.createElement('aside');tools.className='four-lobby-tools';tools.setAttribute('aria-label','大厅显示工具');lobby.append(tools);
 const choose=document.getElementById('choose');choose.classList.add('four-button');tools.append(choose);
 choose.replaceChildren();pic(choose,base+'switch.png').className='four-icon';
 const view=make(tools,'隐藏大厅界面',()=>setClean(true),'four-button four-view');pic(view,base+'four-view.png').className='four-icon';
 const full=make(tools,'全屏',()=>document.getElementById('full').click(),'four-button four-full');pic(full,base+'four-full.png').className='four-icon';
 const restore=make(lobby,'显示大厅界面',()=>setClean(false),'four-button four-restore');pic(restore,base+'four-view.png').className='four-icon';restore.hidden=true;
 function setClean(on){lobby.classList.toggle('four-clean',on);restore.hidden=!on;(on?restore:view).focus({preventScroll:true})}
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&lobby.classList.contains('four-clean'))setClean(false)});
 const stamp=make(lobby,'打开世界记录',()=>openWorkspace('世界记录'),'four-world four-button');
 stamp.innerHTML='<span class="four-world-label">世界记录</span><strong>神之谷</strong><span class="four-tip" aria-hidden="true">›</span>';
 const hunt=make(lobby,'打开讨伐',()=>openWorkspace('讨伐'),'four-hunt four-button');
 hunt.innerHTML='<span class="four-hunt-glyph" aria-hidden="true">⚑</span><strong>讨伐</strong><small>选择关卡</small><span class="four-tip" aria-hidden="true">›</span>';
 const file=make(top,'打开档案',()=>openWorkspace('数据管理'),'four-files four-button');
 file.innerHTML='<span aria-hidden="true" class="four-files-glyph">▱</span><span>档案</span><b>—</b>';
 const count=file.querySelector('b');
 function syncCount(){const n=window.AstralArchiveStore?.read?.()?.list?.length;count.textContent=Number.isInteger(n)?String(n).padStart(2,'0'):'—';file.setAttribute('aria-label',Number.isInteger(n)?'打开档案，共 '+n+' 份':'打开档案')}
 window.addEventListener('storage',syncCount);window.addEventListener('focus',syncCount);
 new MutationObserver(syncCount).observe(lobby,{attributes:true,attributeFilter:['hidden']});
 syncCount();
 const identity=top.querySelector('.at-identity');if(identity)identity.after(file);
})();
