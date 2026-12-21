(()=>{
'use strict';
const A=window.AudioContext||window.webkitAudioContext;
let ctx,stage='boot',paused=false,enabled=window.AstralAudio.gain('bgm')>0;
const tracks={title:{file:'Everblue.mp3'},lobby:{file:'Little_by_Little.mp3'}};
function load(k){
 const t=tracks[k];
 async function decode(query){
  const r=await fetch('assets/audio/'+t.file+query,{cache:'no-store'});
  if(!r.ok)throw Error(t.file);
  return ctx.decodeAudioData(await r.arrayBuffer());
 }
 // Keep a single promise per track. A late title decode cannot repopulate a retired track.
 return t.loading??=decode('').catch(()=>decode('?bundled=1')).catch(e=>{t.loading=null;throw e});
}
function gain(k,fade=.15){
 const t=tracks[k];
 if(!t.gain)return;
 const now=ctx.currentTime,p=t.gain.gain;
 if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(now);
 else {p.cancelScheduledValues(now);p.setValueAtTime(p.value,now)}
 p.linearRampToValueAtTime(enabled&&stage===k?window.AstralAudio.gain('bgm'):0,now+fade);
}
function schedule(k){
 const t=tracks[k];
 if(!t.running||paused||document.hidden||ctx.state!=='running')return;
 if(k==='title'){
  if(t.sources.size)return;
  const s=ctx.createBufferSource();
  s.buffer=t.buffer;s.loop=true;s.loopStart=0;s.loopEnd=t.buffer.duration;
  s.connect(t.gain);t.sources.add(s);
  s.onended=()=>{t.sources.delete(s);s.disconnect()};
  s.start();
  return;
 }
 clearTimeout(t.timer);
 const end=t.buffer.duration,overlap=Math.min(.8,end/2),period=end-overlap;
 if(!(period>0))return;
 while(t.next<ctx.currentTime+1.2){
  const at=Math.max(t.next,ctx.currentTime+.025),s=ctx.createBufferSource(),a=ctx.createGain();
  s.buffer=t.buffer;s.connect(a);a.connect(t.gain);
  a.gain.setValueAtTime(0,at);a.gain.linearRampToValueAtTime(1,at+overlap);
  a.gain.setValueAtTime(1,at+period);a.gain.linearRampToValueAtTime(0,at+end);
  s.start(at,0,end);t.sources.add(s);
  s.onended=()=>{t.sources.delete(s);s.disconnect();a.disconnect()};
  t.next=at+period;
 }
 // Wake just before the next crossfade instead of polling four times a second.
 t.timer=setTimeout(()=>schedule(k),Math.max(100,(t.next-ctx.currentTime-1)*1000));
}
function active(k){return stage===k&&enabled&&!paused&&!document.hidden}
async function start(k,fade=1.5){
 if(!tracks[k]||!active(k))return;
 try{
  ctx??=new A();
  const buffer=await load(k);
  if(!active(k))return;
  await ctx.resume();
  if(!active(k))return;
  const t=tracks[k];
  if(!t.running){
   t.buffer=buffer;t.gain=ctx.createGain();t.gain.gain.value=0;t.gain.connect(ctx.destination);
   t.sources=new Set();t.running=true;t.next=ctx.currentTime+.05;
  }
  schedule(k);
  gain(k,fade);
 }catch(e){console.warn('Astral BGM',e)}
}
function retire(k){
 const t=tracks[k];
 clearTimeout(t.timer);
 t.running=false;
 for(const s of t.sources||[])try{s.stop()}catch{}
 t.gain?.disconnect();
 t.gain=null;t.buffer=null;t.loading=null;
}
window.AstralAudio.subscribe(name=>{
 if(name!=='master'&&name!=='bgm')return;
 const muted=!enabled;
 enabled=window.AstralAudio.gain('bgm')>0;
 for(const k of Object.keys(tracks))gain(k);
 if(enabled&&(muted||!tracks[stage]?.running))start(stage);
});
function pause(){
 paused=true;
 clearTimeout(tracks.lobby.timer);
 ctx?.suspend().catch(()=>{});
}
function resume(){paused=false;start(stage)}
window.AstralTitleMusic={
 pause,resume,
 ready(){if(stage==='boot'){stage='title';start(stage)}},
 stop(){
  if(stage==='lobby')return;
  stage='lobby';
  gain('title',1.5);
  start('lobby');
  setTimeout(()=>retire('title'),1600);
 }
};
document.addEventListener('visibilitychange',()=>document.hidden?pause():resume());
document.addEventListener('pointerdown',()=>{
 if(!tracks[stage]?.running)start(stage);
},{passive:true});
})();
