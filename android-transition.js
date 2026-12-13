(()=>{const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let skipCurrent=false;
async function render(section,change,destination,ready){
 if(skipCurrent||document.hidden){change();return}
 const mode=window.AstralLoading?.mode(section,destination)??(section==='U终端'?'hexa':'direct');
 if(mode==='loading'){const loading=window.AstralLoading?.play(change,ready);if(loading)await loading;else change();return}
 if(reduced.matches){change();return}
 if(mode==='hexa'){
 if(section==='U终端'){const entrance=window.AstralUEntrance?.play(change);if(entrance){await entrance;return}}
 if(!window.AstralHexaV6?.isReady())await Promise.race([window.AstralHexaV6?.ready()||Promise.resolve(null),wait(240)]);
 if(skipCurrent||reduced.matches||document.hidden){change();return}
 const v6=window.AstralHexaV6?.isReady()?window.AstralHexaV6.play(change):null;
 if(v6){await v6;return}
 if(!window.AstralHexaArt?.isReady())await Promise.race([window.AstralHexaArt?.ready()||Promise.resolve(null),wait(180)]);
 if(skipCurrent||reduced.matches||document.hidden){change();return}
 const hexa=window.AstralHexaMotion?.play(change);if(hexa){await hexa;return}
 }
 change();
}
// Keep the same public run contract for all callers, with an independent global lock.
let running=false,queued=null;
async function run(section,change,destination,ready){
 if(typeof change!=='function')throw new TypeError('Missing page transition callback');
 if(running){return new Promise((resolve,reject)=>{if(queued)queued.resolve(false);queued={section,change,destination,ready,resolve,reject}})}
 running=true;skipCurrent=false;
 try{await render(section,change,destination,ready);return true}
 finally{running=false;if(queued){const q=queued;queued=null;run(q.section,q.change,q.destination,q.ready).then(q.resolve,q.reject)}}
}

// Modal pages must load while open for their in-frame session checks, but a
// dialog is in the browser top layer. Hide it until the loading screen exits.
async function openModal(section,dialog,mount){
 if(running||dialog.open)return false;
 let loaded=false,frame=null;
 dialog.setAttribute('data-astral-loading','');
 try{
  await run(section,()=>{frame=mount(()=>{loaded=true})},undefined,()=>({background:loaded,portrait:loaded}));
  return dialog.open;
 }finally{
  dialog.removeAttribute('data-astral-loading');
  if(dialog.open&&frame?.isConnected)frame.focus({preventScroll:true});
 }
}
window.AstralTransition=Object.freeze({run,openModal,isBusy:()=>running,back:()=>{
 if(!running)return false;
 skipCurrent=true;
 if(!window.AstralLoading?.finish()&&!window.AstralUEntrance?.finish()&&!window.AstralHexaV6?.finish())window.AstralHexaMotion?.finish();
 return true;
}});
})();
