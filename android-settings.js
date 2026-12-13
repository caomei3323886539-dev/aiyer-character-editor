/* V5.7.6: original PNG skins for live native settings controls. */
(function(){
'use strict';
const root=document.getElementById('dialog');if(!root)return;
const artRoot='assets/settings-v4/';
const required=Object.freeze(["audio-normal.png","audio-selected.png","basic-normal.png","basic-selected.png","button-apply.png","button-cancel.png","button-reset.png","data-normal.png","data-selected.png","display-normal.png","display-selected.png","divider.png","header-strip.png","icon-close.png","icon-confirm.png","icon-reset.png","option-disabled.png","option-normal.png","option-pressed.png","option-selected.png","panel-frame.png","select-base.png","sidebar-strip.png","slider-fill.png","slider-thumb.png","slider-track.png","switch-off.png","switch-on.png","value-pill.png"]);
function rangePercent(min,max,value){const a=Number(min),b=Number(max),v=Number(value);return Number.isFinite(a)&&Number.isFinite(b)&&Number.isFinite(v)&&b>a?Math.max(0,Math.min(100,(v-a)*100/(b-a))):0}
function sync(){for(const slider of root.querySelectorAll('input[type=range]'))slider.style.setProperty('--asv-fill',rangePercent(slider.min,slider.max,slider.value)+'%')}
root.addEventListener('input',sync);root.addEventListener('change',sync);
root.addEventListener('click',()=>queueMicrotask(sync));
const observer=new MutationObserver(()=>{if(root.open)sync()});observer.observe(root,{attributes:true,attributeFilter:['open']});
function load(name){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=artRoot+name})}
Promise.all(required.map(load)).then(()=>{
 for(const button of root.querySelectorAll('[data-settings-art]')){const n=button.dataset.settingsArt;button.querySelector('.setting-normal').src=artRoot+n+'-normal.png';button.querySelector('.setting-selected').src=artRoot+n+'-selected.png'}
 root.classList.add('asv-art-ready');sync()
}).catch(()=>{root.classList.remove('asv-art-ready')});
window.AstralSettings=Object.freeze({sync,rangePercent});sync();
})();

;(()=>{
 const api=window.AstralUpdater,panel=document.getElementById('titlePackPanel');
 if(!panel||!api?.titlePackStatus)return;
 panel.hidden=false;
 const render=()=>{if(panel.getClientRects().length)document.getElementById('titlePackState').textContent=api.titlePackStatus()};
 document.getElementById('titlePackGet').onclick=()=>api.titlePackDownload();
 document.getElementById('titlePackOpen').onclick=()=>api.titlePackImport();
 document.getElementById('titlePackRemove').onclick=()=>api.titlePackClear();
 new MutationObserver(render).observe(document.getElementById('dialog'),{attributes:true,subtree:true,attributeFilter:['open','hidden']});
 setInterval(render,1000);
})();
;(()=>{
 const api=window.AstralUpdater,panel=document.getElementById('musicPackPanel');
 if(!panel||!api?.musicPackStatus)return;
 panel.hidden=false;
 const render=()=>{if(panel.getClientRects().length)document.getElementById('musicPackState').textContent=api.musicPackStatus()};
 document.getElementById('musicPackGet').onclick=()=>api.musicPackDownload();
 document.getElementById('musicPackOpen').onclick=()=>api.musicPackImport();
 document.getElementById('musicPackRemove').onclick=()=>api.musicPackClear();
 new MutationObserver(render).observe(document.getElementById('dialog'),{attributes:true,subtree:true,attributeFilter:['open','hidden']});
 setInterval(render,1000);
})();
;(()=>{
 const api=window.AstralUpdater,panel=document.getElementById('portraitPackPanel');
 if(!panel||!api?.portraitPackStatus)return;
 panel.hidden=false;
 const render=()=>{if(panel.getClientRects().length)document.getElementById('portraitPackState').textContent=api.portraitPackStatus()};
 document.getElementById('portraitPackGet').onclick=()=>api.portraitPackDownload();
 document.getElementById('portraitPackOpen').onclick=()=>api.portraitPackImport();
 document.getElementById('portraitPackRemove').onclick=()=>api.portraitPackClear();
 document.getElementById('portraitPackPreview').onclick=()=>{
  const viewer=document.createElement('dialog'),img=document.createElement('img'),close=document.createElement('button');
  viewer.style.cssText='border:0;border-radius:18px;background:linear-gradient(140deg,#e9f7ff,#f4edff);padding:8px;max-height:96dvh';
  img.alt='斯蕾缇娅 · 全身立绘';img.style.cssText='display:block;max-width:84vw;height:79dvh;object-fit:contain';
  close.textContent='返回';close.type='button';close.style.cssText='display:block;margin:auto;border:0;border-radius:20px;background:#d5eeff;color:#244875;padding:7px 35px;font:inherit';
  close.onclick=()=>viewer.close();viewer.onclose=()=>viewer.remove();
  img.onerror=()=>{viewer.close();window.AstralMessage.notify('请先下载高清立绘或导入斯蕾缇娅立绘包')};
  viewer.append(img,close);document.body.append(viewer);viewer.showModal();
  img.src='assets/official-art/slaytia-v1/portrait.png?v='+Date.now();
 };
 new MutationObserver(render).observe(document.getElementById('dialog'),{attributes:true,subtree:true,attributeFilter:['open','hidden']});
 setInterval(render,1000);
})();
;(()=>{
function nightScene(op,t,blink,response,mode,look){
 const {sin,cos,min,max,abs,PI}=Math,sm=x=>(x=min(1,max(0,x)),x*x*(3-2*x))
 const push=()=>op('S'),pop=()=>op('R'),move=(x,y,a=0,sx=1,sy=sx)=>op('M',x,y,a,sx,sy)
 const image=(key,x=0,y=0,w=960,h=540,a=1)=>op('I',key,x,y,w,h,a)
 const clip=(...pts)=>op('C',pts.length/2,...pts),glow=(x,y,r,a,g=.8,b=.48)=>op('G',x,y,r,a,g,b)
 const fill=(color,alpha,...pts)=>op('P',parseInt(color,16),alpha,pts.length/2,...pts)
 const u=t*1.57,q=sm((t-9)/5),z=t<4.5?2.32-.09*sm(t/4.5):1+(1-q)*(1.14-.08*sm((t-4.5)/4.5))
 let x=t<4.5?416+14*sm(t/4.5):480+(1-q)*(229-10*sm((t-4.5)/4.5)),y=t<4.5?415:270-52*(1-q)
 push();move(480,270,0,z);move(-x,-y);image('bg')
 // Matte under the collar and temples, kept inside the silhouette.
 let breath=sin(u)+.19*sin(2*u-.6),nod=response*(mode===1?3:1.35)
 let dy=-1.38*breath+nod,tilt=.004*sin(u*.48)+response*(mode===1?-.031:.024)
 fill('533464',1,596,222,676,211,689,268,600,286)
 fill('c3a8db',1,572,164,589,158,596,224,570,223)
 push();move(641,396,0,1,1-dy*.0037);move(-641,-396)
 clip(489,372,551,284,600,227,678,211,754,255,793,341,746,385,633,396,541,388);image('bg');pop()
 push();move(636,235+dy,tilt);move(-636,-235)
 push();clip(519,154,543,95,580,55,639,48,701,81,740,128,730,202,681,248,612,254,559,232,536,207);image('bg');pop()
 // Irises travel inside fixed eye masks.
 for(let [cx,cy] of [[596.7,182.4],[646.8,156.9]]){
 push();move(cx,cy,-.43);clip(-10,-3,-5,-7,4,-7,10,-3,8,5,3,8,-5,7,-9,3)
 move(look*1.8,response*1.3);move(0,0,.43);image('bg',-cx,-cy);pop()}
 let k=max(blink,response*(mode===0?1:.24))
 drawLids(op,k)
 if(response){
 for(let cx of [605,662])glow(cx,cx===605?197:172,15,response*.46,.38,.53)
 push();move(636,204,-.43);fill('f4cbd6',response,-10,-2,10,-2,10,4,-10,4)
 fill('9b5369',response,-9,-2,0,1,8,-2,4,1,0,2.2,-5,1);pop()}
 // Each joint inherits its parent's rotation. The ends lag behind the roots.
 function chain(key,X,Y,W,H,A,pivot,amp,phase,mirror=1,opacity=.86){
 push();move(X,Y,A,mirror,1)
 for(let j=0;j<4;j++){
 const step=H/4,theta=amp*(.48+j*.27)*(sin(u*1.21+phase-j*.48)+.26*sin(2.7*u-j)+response*1.45)
 move(0,j?step:0,theta);push();clip(-W,0,W,0,W,step+.55,-W,step+.55)
 image(key,-W*pivot,-step*j,W,H,opacity);pop()
 }pop()}
 chain('r',711,125,29,90,-.69,.88,.046,2)
 chain('w',548,118,22,117,.03,.87,.04,1)
 chain('l',687,183,37,116,.13,.15,.025,1.4)
 pop()
 for(let j=0;j<4;j++)chain(j%2?'p':'f',772+j*15,158+j*16,39,104-j*3,-.32+.08*j,j%2?.89:.1,.029+.008*j,3-j*.53,j%2?-1:1,.74)
 chain('f',502,170,32,99,.29,.08,.034,1,-1)
 chain('h',555,248+dy,103,68,.08,.96,.046,0)
 chain('h',774,318+dy,104,82,-.1,.96,.051,1,-1)
 chain('d',779,332+dy,44,55,-.04,.87,.03,.3,1,.78)
 glow(201,312,110,.25+.055*sin(2*u)+.024*sin(4.4*u));glow(205,452,94,.15+.05*sin(1.5*u))
 for(let j=0;j<3;j++)for(let l=0;l<39;l++){let v=l/39;glow(263+9*j+v*(9*sin(u-5*v+j*1.9)+6),364-64*v,2+5*v,.062*sin(v*PI),.94,1)}
 for(let j=0;j<56;j++){let v=(t/9+j*.618)%1,X=j*137.31%968+10*sin(6.283*v+j),Y=j*71.23%570-47*v
 if(X>565&&X<700&&Y<223)continue
 let a=sin(PI*v)**2*(.6+.36*sin(1.5*u+j));glow(X,Y,4+j%7,a*.42,.89,.74);glow(X,Y,1.5+j%3,a,.98,.91)}
 glow(629,29,35,.28+.17*sin(u),.51,.85);pop()
 if(abs(t-4.5)<.62)fill('fffaff',sm(1-abs(t-4.5)/.62),0,0,960,0,960,540,0,540)
}
function blinkAt(dt){
 const v=Math.max(0,Math.min(1,dt<0?1+dt/.087:1-(dt-.027)/.149))
 return v*v*(3-2*v)
}
function drawLids(op,k){
 if(k<.012)return
 op('S');op('M',986*960/1672,220*960/1672,0,320/1672,320/1672)
 const paint=(c,a,p)=>op('P',parseInt(c,16),a,p.length/2,...p)
 const curve=(p)=>{let a=[];for(let i=0;i<=26;i++){let t=i/26,u=1-t
 for(let j=0;j<2;j++)a.push(p[j]*u**3+3*p[j+2]*u*u*t+3*p[j+4]*u*t*t+p[j+6]*t**3)}return a}
 function area(a,b){let p=curve(a),q=curve(b);for(let j=q.length-2;j>=0;j-=2)p.push(q[j],q[j+1]);return p}
 for(let right of [true,false]){
 const top=right?[316,180,341,96,474,44,532,94]:[46,323,58,232,160,202,211,281]
 const open=right?[330,188,371,111,472,105,503,132]:[63,322,85,273,171,233,213,302]
 const shut=right?[330,184,386,220,468,181,502,131]:[59,304,97,342,164,353,214,304]
 const bottom=right?[330,187,404,258,492,199,510,111]:[54,320,112,378,175,360,215,303]
 const mix=(a,b,t)=>a.map((x,j)=>x+(b[j]-x)*t)
 let edge=mix(open,shut,k),alpha=Math.min(1,k*6)
 let skin=right?'efc2d0':'f2c8d2'
 paint(skin,alpha,area(top,edge))
 paint('e9b6c7',alpha*.52,area(top,mix(top,edge,.4)))
 if(k>.57)paint(skin,Math.min(1,(k-.57)*2.6),area(shut,bottom))
 if(k>.8)paint(skin,Math.min(1,(k-.8)*7),area(mix(edge,top,.11),bottom))
 if(k>.83&&right)paint(skin,Math.min(1,(k-.83)*8),[387,186,478,155,478,190,420,211,395,211])
 let lash=edge.slice();lash[3]-=29-16*k;lash[5]-=27-13*k
 if(right){lash[6]+=16;lash[7]-=14}else{lash[0]-=11;lash[1]-=10}
 paint('512941',alpha,area(edge,lash))
 let accent=mix(edge,lash,.66)
 paint('351c37',alpha,area(edge,accent))
 const p=curve(edge),j=right?46:6,x=p[j],y=p[j+1],d=right?1:-1
 paint('47243b',alpha,[x-6*d,y-6,x+19*d,y-17,x+4*d,y-2])
 }
 op('R')
}
async function showNight(pack,host){
 if(pack.id!=='CHR-900001'||pack.version!==1)throw Error('角色或版本不匹配')
 const D=document,images={},mix=window.AstralAudio,gain=k=>mix?mix.gain(k):k==='bgm'?.65:1
 await Promise.all(['bg','h','p','r','d','w','l','f'].map(async key=>{
 const im=images[key]=new Image();im.src=pack[key];await im.decode()}))
 const root=D.createElement('dialog')
 root.style.cssText='margin:auto;padding:0;border:none;max-width:none;max-height:none;width:100vw;height:100vh;background:#080e21;color:white;overflow:hidden'
 root.innerHTML=`<main style="width:min(100vw,177.77778vh);position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)">
 <canvas width="1280" height="720" style="display:block;width:100%;touch-action:manipulation"></canvas>
 <nav style="position:absolute;right:3%;top:4%;display:flex;gap:.7vw"></nav>
 <aside style="position:absolute;bottom:5%;left:5%;width:84%;box-sizing:content-box;padding:1.4vw 3%;font:clamp(13px,2vw,26px) sans-serif;pointer-events:none;background:linear-gradient(110deg,#101831ee,#172043bc);border-left:3px solid #9ae8ff;border-radius:9px;opacity:0;transition:opacity .3s;color:white"></aside></main>`
 D.body.append(root);root.showModal();if(host)window.nightDialog=root
 const cv=root.querySelector('canvas'),c=cv.getContext('2d'),box=root.querySelector('aside'),nav=root.querySelector('nav')
 const music=new Audio(pack.NightLamp),speech=window.speechSynthesis
 music.loop=true
 let t=0,prev=performance.now(),paused=false,started=false,frame,mode=0,touch=-10,next=2,look=0,target=0,shift=1,enabled=true,timer,disposed=false
 const sync=()=>music.volume=gain('bgm'),off=mix&&mix.subscribe(sync);sync()
 const say=(line,ms=4000)=>{clearTimeout(timer);box.textContent=line;box.style.opacity=1;timer=setTimeout(()=>box.style.opacity=0,ms)}
 function quiet(){window.AstralUpdater?.memorialSpeak?.(-1,0);music.pause();if(speech)speech.cancel();if(mix)mix.stopVoice()}
 function resume(){if(started&&!paused&&!D.hidden)music.play().catch(()=>say('浏览器未开启音乐，请再次点击画面'))}
 function btn(label,fn){let el=D.createElement('button');el.type='button';el.textContent=label;el.onclick=fn;el.style.cssText='color:#fff;font:clamp(11px,1.35vw,19px) sans-serif;padding:.55em 1em;border-radius:2em;background:#10193791;border:1px solid #def8;cursor:pointer';nav.append(el);return el}
 const replay=btn('重播',()=>{t=0;touch=-10;next=2;shift=1;quiet();music.currentTime=0;box.style.opacity=0;start()})
 const skip=btn('进入大厅',()=>{if(t<14){t=14;next=16;start()}else talk(0)})
 const voice=btn('语音 开',()=>{enabled=!enabled;voice.textContent=enabled?'语音 开':'语音 关';if(!enabled){speech?.cancel();window.AstralUpdater?.memorialSpeak?.(-1,0)}})
 const play=btn('暂停',()=>{if(!paused){paused=true;quiet();play.textContent='继续'}else start()})
 if(host)btn('返回',()=>root.close())
 else btn('全屏',()=>D.fullscreenElement?D.exitFullscreen():root.requestFullscreen&&root.requestFullscreen())
 const enter=btn('✧  夜航灯下　点击开启',start)
 enter.style.cssText+=';position:absolute;right:0;top:38vh;width:max-content;white-space:nowrap;font-size:clamp(15px,2vw,26px);background:#101830d9'
 function start(){if(!started){started=true;window.AstralTitleMusic?.pause();enter.remove()}paused=false;play.textContent='暂停';resume()}
 function talk(i){
 if(!started||paused)start()
 if(t<14){t=14;next=16;return}
 mode=i;touch=t
 const line=['……还没睡吗？茶还温着。','羽翼？……请轻一点。','这页记的是神之谷的航道。要听我读吗？'][i]
 say('斯蕾缇娅　 '+line)
 speech?.cancel()
 if(!enabled||!gain('voice'))return
 if(pack.voices?.[i]&&mix){mix.playVoice(pack.voices[i]);return}
 if(host&&window.AstralUpdater?.memorialSpeak){window.AstralUpdater.memorialSpeak(i,gain("voice"));return}
 if(!speech||!window.SpeechSynthesisUtterance)return
 const v=new SpeechSynthesisUtterance(line);v.lang='zh-CN';v.volume=gain('voice');v.rate=.91;v.pitch=1.08
 const zh=speech.getVoices().filter(a=>/^zh/i.test(a.lang));v.voice=zh.find(a=>a.localService)||zh[0]||null;speech.speak(v)
 }
 function point(e){let b=cv.getBoundingClientRect();return [(e.clientX-b.left)*960/b.width,(e.clientY-b.top)*540/b.height]}
 cv.onpointermove=e=>{target=Math.max(-1,Math.min(1,(point(e)[0]-630)/210));shift=t+2}
 cv.onclick=e=>{let [x,y]=point(e);if(!started||paused){start();return}
 if(t<14||y>385&&x>215&&x<605)talk(2)
 else if(x>765||x>410&&x<530&&y>150&&y<300)talk(1)
 else if(x>480&&y<465)talk(0)}
 function op(code,...a){
 if(code==='S')c.save()
 if(code==='R')c.restore()
 if(code==='M'){c.translate(a[0],a[1]);c.rotate(a[2]);c.scale(a[3],a[4])}
 if(code==='I'){c.globalAlpha=a[5];c.drawImage(images[a[0]],...a.slice(1,5));c.globalAlpha=1}
 if(code==='C'||code==='P'){
 if(code==='P'){c.fillStyle='#'+a.shift().toString(16).padStart(6,'0');c.globalAlpha=a.shift()}
 a.shift();c.beginPath();for(let i=0;i<a.length;i+=2)c.lineTo(a[i],a[i+1])
 if(code==='C')c.clip();else{c.fill();c.globalAlpha=1}}
 if(code==='G'){const [x,y,r,alpha,g,b]=a,grad=c.createRadialGradient(x,y,0,x,y,r)
 for(let s of [0,.25,.55,1])grad.addColorStop(s,'rgba(255,'+Math.round(g*255)+','+Math.round(b*255)+','+alpha*(1-s)**2+')')
 c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2)}}
 c.scale(4/3,4/3)
 function loop(now){
 if(disposed)return
 let dt=Math.min(.08,(now-prev)/1000);prev=now
 if(!paused&&!D.hidden){
 if(started)t+=dt
 if(t>next+.16)next=t+2.3+Math.random()*4.4
 if(t>shift){target=Math.random()*1.6-.8;shift=t+1.5+Math.random()*3}
 look+=(target-look)*(1-Math.exp(-dt*6))
 let R=Math.max(0,Math.min(1,(t-touch)*3,(touch+2.75-t)*2.5))
 nightScene(op,started?t:14,blinkAt(t-next),R,mode,look)
 skip.textContent=t<14?'进入大厅':'对话'
 }
 frame=requestAnimationFrame(loop)}
 const visibility=()=>D.hidden?quiet():resume()
 D.addEventListener('visibilitychange',visibility)
 root.onclose=()=>{disposed=true;delete window.nightDialog;cancelAnimationFrame(frame);clearTimeout(timer);quiet();off?.();D.removeEventListener('visibilitychange',visibility);root.remove();if(started)window.AstralTitleMusic?.resume()}
 if(!host)root.oncancel=e=>e.preventDefault()
 loop(prev)
}
const api=window.AstralUpdater,anchor=document.getElementById('portraitPackPanel')
if(api?.memorialPackStatus&&anchor){
 const panel=document.createElement('div')
 panel.innerHTML='<h3>记忆大厅</h3><p>斯蕾缇娅 · 夜航灯下　<span></span></p><div style="display:flex;gap:6px;flex-wrap:wrap"></div>'
 anchor.after(panel)
 const status=panel.querySelector('span')
 function add(label,run){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=run;panel.querySelector('div').append(b)}
 status.setAttribute('role','status')
 add('下载场景',()=>{
 status.textContent='正在检查网络…'
 try{api.memorialPackDownload()}catch(e){alert('下载服务不可用，请重新打开应用或导入 AML。')}
 })
 add('导入 AML',()=>api.memorialPackImport())
 add('进入大厅',async()=>{try{
 const res=await fetch('assets/memorial/CHR-900001/v1/NightLamp.aml',{cache:'no-store'})
 if(!res.ok)throw Error()
 await showNight(await res.json(),true)
 }catch(e){alert('请先下载或导入完整的《夜航灯下》场景包。')}})
 add('清理',()=>api.memorialPackClear())
 const refresh=()=>{if(panel.getClientRects().length)status.textContent=api.memorialPackStatus()}
 refresh();setInterval(refresh,900)
}
})();