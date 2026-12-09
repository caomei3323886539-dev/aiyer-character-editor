(() => {
  'use strict';
  const comic='assets/character/hunt/sortie-comic.png';
  function el(parent,tag,cls,value) {
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(value!=null)node.textContent=value;
    parent.append(node);
    return node;
  }
  function mount(root,{stage,portrait,complete,cancel}) {
    const screen=el(root,'section','ahl-screen');
    screen.setAttribute('aria-label','出战加载小剧场');
    const back=el(screen,'button','ahl-back astral-back-button','');
    back.type='button';back.setAttribute('aria-label','返回编队');back.onclick=cancel;
    screen.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();cancel();}});
    const middle=el(screen,'div','ahl-middle');
    el(middle,'small','ahl-series','ASTRAL ARCHIVE　✦　小剧场 01');
    el(middle,'h2','','出战前的最短路线');
    const picture=el(middle,'img','ahl-comic');
    picture.alt='四格漫画：斯蕾缇娅提醒先确认弱点，菲莉娅提议抄近路。看到训练魔物后，菲莉娅决定走大路。';
    picture.width=950;picture.height=950;picture.src=comic;
    picture.onerror=()=>{picture.hidden=true;el(middle,'p','ahl-fallback','✦　星桥演练 · 准备出战');};
    const stageChip=el(screen,'div','ahl-stage',stage.id+'　'+stage.title);
    stageChip.setAttribute('aria-hidden','true');
    const foot=el(screen,'footer','ahl-footer');
    const loading=el(foot,'div','ahl-progress');
    const label=el(loading,'strong','','Now Loading…');
    const progress=el(loading,'progress','');progress.max=1;progress.setAttribute('aria-label','战斗资源加载');
    const u=el(foot,'img','ahl-u');u.src='assets/loading-v1/u-avatar.png';u.alt='';
    const skip=el(foot,'button','ahl-skip','跳过漫画');skip.type='button';skip.disabled=true;
    let closed=false,ready=false,enough=false;
    const opened=performance.now();
    const minTimer=setTimeout(()=>{enough=true;if(ready)finish();},2750);
    const limit=setTimeout(finish,5000);
    function cleanup(){closed=true;clearTimeout(minTimer);clearTimeout(limit);screen.remove();}
    function finish(){if(closed)return;cleanup();complete();}
    function markedReady(){
      if(closed)return;
      ready=true;progress.value=1;label.textContent='Now Loading…';
      skip.disabled=false;
      if(enough)finish();
    }
    skip.onclick=()=>{if(ready&&performance.now()-opened>=300)finish();};
    function preload(src) {
      const image=new Image();image.src=src;
      return image.decode();
    }
    const sources=['assets/character/hunt/skybridge-cover.png','assets/character/hunt/training-sentinel.png',
      'assets/character/hunt/void-orbit.png','assets/character/hunt/ice-orbit.png'];
    if(portrait)sources.push(portrait);
    Promise.allSettled([picture.decode(),...sources.map(preload)]).then(markedReady);
    back.focus({preventScroll:true});
    return cleanup;
  }
  window.AstralHuntLoading=Object.freeze({mount});
})();
