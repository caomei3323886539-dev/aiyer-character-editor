(()=>{'use strict';
const files={A:'Astral_V7_A_BluePop.wav',B:'Astral_V7_B_SoftBlue.wav',C:'Astral_V7_C_CrystalBlue.wav',battleHit:'apb-hit.wav',battleElement:'apb-element.wav',battleUltimate:'apb-ultimate.wav',battleHeal:'apb-heal.wav',battleShield:'apb-shield.wav',battleBuff:'apb-buff.wav'};
const mapping={...Object.fromEntries(Object.keys(files).filter(k=>k.startsWith('battle')).map(k=>[k,k])),click:'A',confirm:'C',back:'B',tab:'C',success:'C',cancel:'B'};
let ctx,master,volume=window.AstralAudio.gain("sfx"),enabled=volume>0;const buffers=new Map(),loads=new Map(),voices=new Set(),battleVoices=new Set();
function init(){if(ctx)return;ctx=new (window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=volume;master.connect(ctx.destination);for(const k of ['A','B','C'])load(k)}
function load(k){if(buffers.has(k))return Promise.resolve(buffers.get(k));if(loads.has(k))return loads.get(k);const p=fetch('assets/audio/sfx/'+files[k]).then(r=>{if(!r.ok)throw Error(k);return r.arrayBuffer()}).then(b=>ctx.decodeAudioData(b)).then(b=>{buffers.set(k,b);return b}).catch(()=>null).finally(()=>loads.delete(k));loads.set(k,p);return p}
async function play(n='click',valid=()=>true){if(!enabled||document.hidden||!valid())return;try{init();const k=mapping[n]||'A';await ctx.resume();const b=await load(k);if(!b||!enabled||document.hidden||ctx.state!=='running'||!valid())return;while(voices.size>=6){const old=voices.values().next().value;voices.delete(old);try{old.stop()}catch{}}const source=ctx.createBufferSource();source.buffer=b;source.connect(master);voices.add(source);if(k.startsWith('battle'))battleVoices.add(source);source.onended=()=>{voices.delete(source);battleVoices.delete(source);source.disconnect()};source.start()}catch{}}
window.AstralAudio.subscribe(name=>{
 if(name!=='master'&&name!=='sfx')return;
 volume=window.AstralAudio.gain('sfx');enabled=volume>0;
 if(master)master.gain.value=volume;
});
document.getElementById('sfxVolume').addEventListener('change',()=>play());
document.addEventListener('click',e=>{const b=e.target.closest('button,a,[role=button]');if(!b||b.disabled||b.getAttribute('aria-disabled')==='true')return;const t=(b.textContent||'').trim();play(b.dataset.sfx||(b.classList.contains('astral-back-button')||/返回|关闭/.test(t)?'back':/取消/.test(t)?'cancel':/确认|点击进入|写入|保存|生成/.test(t)?'confirm':b.closest('#nav')||b.hasAttribute('data-open')?'tab':'click'))},true);
document.addEventListener('change',e=>{if(e.target.matches('select'))play('click')});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&ctx){for(const v of voices)try{v.stop()}catch{}ctx.suspend().catch(()=>{})}});window.AstralTouch={play,stopBattle(){for(const v of battleVoices)try{v.stop()}catch{}battleVoices.clear()}};try{init()}catch{}
})();