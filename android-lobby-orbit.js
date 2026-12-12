/* The art is decorative. Every destination keeps its native button and route. */
(()=>{
 'use strict';
 const lobby=document.getElementById('lobby'),nav=document.getElementById('nav');
 const base='assets/lobby-suntrack/';
 const navIcons={'星辉大厅':'lobby','角色':'character','背包':'backpack','武器系统':'weapon','契约物':'contract','招募':'recruit'};
 function icon(button,key){
  const image=new Image();
  image.alt='';
  image.onload=()=>{button.prepend(image);button.classList.add('orbit-ready')};
  image.src=base+key+'.png';
 }
 for(const button of nav.querySelectorAll('[data-section]'))icon(button,navIcons[button.dataset.section]);
 const terminal=document.getElementById('terminalOpen');
 icon(terminal,'terminal');
 const rail=document.createElement('div');
 rail.className='orbit-rail';
 rail.setAttribute('aria-hidden','true');
 nav.append(rail);

 const tools=document.createElement('aside');
 tools.className='orbit-tools';
 tools.setAttribute('aria-label','日常');
 lobby.append(tools);
 function shortcut(key,title,onclick){
  const button=document.createElement('button');
  button.type='button';
  const label=document.createElement('span');label.textContent=title;button.append(label);
  button.onclick=onclick;
  icon(button,key);
  tools.append(button);
 }
 const notice=(title,body)=>window.AstralMessage.notice(body,{title});
 shortcut('news','公告',()=>{
  if(!window.AstralUpdateUI?.openNews?.())notice('公告','暂时无法打开公告，请稍后重试。');
 });
 shortcut('task','任务',()=>notice('任务','任务中心尚未开放。'));
 shortcut('calendar','签到',()=>notice('签到','每日签到尚未开放。'));

 const events=[
  ['星巡之约','limitedTab',base+'postcard.png'],
  ['晴空来信','letterTab','assets/recruitment/star-orbit/letter.png'],
  ['花间絮语','flowersTab','assets/recruitment/star-orbit/flowers.png']
 ];
 const stamp=document.createElement('button');
 stamp.type='button';
 stamp.className='orbit-stamp';
 const label=document.createElement('span'),dots=document.createElement('i');
 dots.setAttribute('aria-hidden','true');
 for(const event of events)dots.append(document.createElement('b'));
 stamp.append(label,dots);
 lobby.append(stamp);
 let current=0,timer;
 function render(){
  const [name,id,image]=events[current];
  label.textContent=name;
  stamp.dataset.pool=id;
  stamp.style.setProperty('--scene','url("'+image+'")');
  stamp.setAttribute('aria-label','查看招募 · '+name);
  [...dots.children].forEach((dot,i)=>dot.classList.toggle('lit',i===current));
 }
 stamp.onclick=()=>window.AstralRecruit.openFromNav(stamp.dataset.pool);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function schedule(){
  clearInterval(timer);
  if(reduced.matches||document.hidden||lobby.hidden||document.body.classList.contains('terminal-active'))return;
  timer=setInterval(()=>{
   if(document.querySelector('dialog[open],#launchTitle')||stamp.matches(':active,:focus-visible,:hover'))return;
   current=(current+1)%events.length;
   render();
  },4500);
 }
 document.addEventListener('visibilitychange',schedule);
 reduced.addEventListener('change',schedule);
 const watch=new MutationObserver(schedule);
 watch.observe(lobby,{attributes:true,attributeFilter:['hidden']});
 watch.observe(document.body,{attributes:true,attributeFilter:['class']});
 render();
 schedule();
})();
