(()=>{
'use strict';
const key='astral_audio_mix_v1';
function read(k){try{return localStorage.getItem(k)}catch{return null}}
const legacy=(k,def)=>{const v=read(k);return v!=null&&v!==''&&Number.isFinite(+v)?Math.round(+v*100):def};
const levels={
 master:100,
 bgm:read('astral_bgm_enabled')==='0'?0:legacy('astral_bgm_lobby',legacy('astral_bgm_title',65)),
 sfx:read('astral_sfx_enabled')==='0'?0:legacy('astral_sfx_volume',45),
 voice:100
};
let stored;
try{stored=JSON.parse(read(key))}catch{}
const clamp=n=>Math.min(100,Math.max(0,Math.round(n)));
const listeners=new Set();
function gain(channel){return levels.master*levels[channel]/10000}
for(const name of Object.keys(levels)){
 const slider=document.getElementById(name+'Volume'),label=document.getElementById(name+'Value');
 levels[name]=clamp(Number.isFinite(stored?.[name])?stored[name]:levels[name]);
 const draw=()=>{slider.value=levels[name];label.textContent=levels[name]+'%';slider.setAttribute('aria-valuetext',label.textContent)};
 draw();
 slider.addEventListener('input',()=>{
  levels[name]=clamp(slider.valueAsNumber);draw();
  try{localStorage.setItem(key,JSON.stringify(levels))}catch{
   window.AstralMessage?.notify('音量已调整，设备存储不足，无法记住本次设置','error')
  }
  for(const update of listeners)update(name);
 });
}
let current;
function stopVoice(){if(current){current.pause();current=null}}
async function playVoice(src){
 stopVoice();
 const track=current=new Audio(src);
 track.volume=gain('voice');
 track.onended=()=>{if(current===track)current=null};
 try{await track.play()}catch(e){if(current===track)current=null;throw e}
}
listeners.add(()=>{if(current)current.volume=gain('voice')});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopVoice()});
window.AstralAudio=Object.freeze({gain,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},playVoice,stopVoice});
})();