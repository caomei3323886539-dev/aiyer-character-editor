/* The art is decorative. Every destination keeps its native button and route. */
(()=>{
 'use strict';
 const lobby=document.getElementById('lobby'),nav=document.getElementById('nav');
 const keys=['lobby','character','backpack','weapon','contract','recruit','phone'];
 function icon(button,key){
  const image=new Image();
  image.alt='';
  image.onload=()=>{button.prepend(image);button.classList.add('orbit-ready')};
  image.src='assets/lobby-orbit/'+key+'.png';
 }
 [...nav.children].forEach((button,i)=>icon(button,keys[i]));
 const rail=document.createElement('div');
 rail.className='orbit-rail';
 rail.setAttribute('aria-hidden','true');
 for(const angle of [-52,-38,-23,-5,13,31,44,60,75]){
  const star=document.createElement('i');
  const radians=angle*Math.PI/180;
  star.style.left=(50-50*Math.cos(radians))+'%';
  star.style.top=(50+50*Math.sin(radians))+'%';
  rail.append(star);
 }
 nav.append(rail);

 const tools=document.createElement('aside');
 tools.className='orbit-tools';
 tools.setAttribute('aria-label','日常');
 lobby.append(tools);
 function shortcut(key,title,onclick){
  const button=document.createElement('button');
  button.type='button';
  button.textContent=title;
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
  ['星巡之约','limitedTab','letter'],
  ['晴空来信','letterTab','letter'],
  ['花间絮语','flowersTab','flowers']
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
  stamp.style.setProperty('--scene','url("assets/recruitment/star-orbit/'+image+'.png")');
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
