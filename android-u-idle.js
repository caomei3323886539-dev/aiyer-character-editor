/* U Terminal idle: original raster art, independently deformed layers and eyelids. */
(function(){
'use strict';
const WIDTH=1024, HEIGHT=864, TAU=Math.PI*2;
const parts=[
 // atlas x/y/w/h, model x/y, pivot x/y, bend, travel
 [0,0,120,113,604,105,630,150,.028,1.3],
 [122,0,128,212,616,162,650,202,.043,2.2],
 [252,0,154,137,414,99,464,136,.009,.64],
 [408,0,104,241,303,137,376,170,.021,1.6],
 [514,0,226,396,144,459,302,518,.026,2.4],
 [0,398,278,357,580,205,618,250,.025,2],
 [280,398,175,355,702,481,800,516,.032,2.6],
 [457,398,179,185,292,639,400,672,.022,1.7],
 [0,757,139,135,402,649,466,680,.021,1.65]
];
const partSettings=[
 [2,.33,1.10,1.82,.10,.16,.78],
 [2,1.13,1.17,1.80,.34,.25,1.16],
 null,
 [3,.55,1.09,1.64,.23,.19,.83],
 [2,1.46,.74,1.20,.40,.23,1.03],
 [2,1.07,.84,1.28,.28,.17,.91],
 [2,1.76,.79,1.20,.46,.23,1.12]
];
const visualGain=[[1.85,1.55],[2.05,1.64],[2.10,1.60],[1.82,1.56],[1.70,1.42],[1.75,1.44],[1.72,1.48]];
const eyes=[
 {rect:[420,191,75,53],nodes:[424,216,225,220,432,212,226,222,442,207,227,224,454,203,232,226,465,202,234,227,475,206,233,226,483,213,230,224,490,219,226,222]},
 {rect:[514,174,74,52],nodes:[518,195,202,201,525,190,204,203,535,186,212,207,546,185,215,209,557,185,215,208,567,185,207,204,578,188,197,195,583,189,195,192]}
];
const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
function createBlink(random=Math.random){
 const sample=(lo,hi)=>lo+(hi-lo)*random();
 let next=2.488,group=[],previousDouble=false,first=true;
 const blink=(start,second)=>[start,second?sample(.061,.079):sample(.070,.090),second?sample(.041,.058):sample(.075,.097),second?sample(.111,.135):sample(.122,.150)];
 return {at(t){
  if(t>=next){
   // Skip missed blinks rather than bunching them up after an interruption.
   const start=t-next>.4?t:next;
   const one=blink(start,false);
   const double=!first&&!previousDouble&&random()<.27;
   group=[one];
   if(double)group.push(blink(one.reduce((a,b)=>a+b,0)+sample(.085,.130),true));
   first=false;previousDouble=double;
   next=start+2.8+(random()+random())*1.3+(double?.34:0);
  }
  for(const [start,down,hold,up] of group){
   const d=t-start;
   if(d<0)break;
   if(d<down)return ease(d/down);
   if(d<down+hold)return 1;
   if(d<down+hold+up)return 1-ease((d-down-hold)/up);
  }
  return 0;
 }};
}
if(typeof module!=='undefined'&&module.exports){module.exports={createBlink,parts,eyes};return}
const terminal=document.getElementById('terminal');
const fallback=terminal?.querySelector('.u-person');
if(!fallback)return;
const css=document.createElement('style');
css.textContent=`
#terminal.terminal-v3 .u-person{top:7.8dvh;height:171dvh!important}
#terminal.terminal-v3 .u-rig{height:96.1875dvh!important}
@media(orientation:portrait){
 #terminal.terminal-v3 .u-person{top:12dvh;height:190dvh!important}
 #terminal.terminal-v3 .u-rig{height:106.875dvh!important}
}`;
document.head.append(css);
const canvas=document.createElement('canvas');
canvas.width=WIDTH;canvas.height=HEIGHT;canvas.className='u-person u-rig';
canvas.style.visibility='hidden';canvas.setAttribute('aria-hidden','true');
fallback.after(canvas);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const V=`
attribute vec2 aUnit;
uniform vec4 uRect;
varying vec2 vPosition;
void main(){
 vPosition=uRect.xy+aUnit*uRect.zw;
 vec2 clip=vPosition*vec2(2.0/1024.0,-2.0/864.0)+vec2(-1.,1.);
 gl_Position=vec4(clip,0.,1.);
}`;
const F=`
varying vec2 vPosition;
uniform sampler2D uTex;
uniform vec2 uTexDim,uAtlas,uOrigin,uPivot,uGain;
uniform vec4 uMotion,uMore,uEye[8];
uniform float uTime,uBlink;
uniform int uKind;
vec2 displaced(vec2 d) {
 float w=clamp(length(d)/uMore.w*1.3,0.,1.);
 float a=uTime;
 if(uKind==3){
  float left=1./(1.+exp(clamp((d.x-14.)/8.3,-30.,30.)));
  float depth=clamp((d.y-5.)/73.,0.,1.);
  float p=2.*a-.33-depth*.67+.18*sin(a+.4);
  float q=3.*a-1.02-depth*.91+.18*sin(a-.7);
  return pow(depth,1.8)*uGain*vec2(2.4*left*sin(p)+3.15*(1.-left)*sin(q),.79*left*sin(p+.8)+1.07*(1.-left)*sin(q+.67));
 }
 float angle;
 float amp=uMotion.w;
 if(uKind==4){
  float wave=2.*a-uMotion.y-w*.9;
  angle=uMotion.z*(.82*sin(wave)+.18*sin(2.*wave-.32));
  return vec2(-d.y*angle*w+amp*sin(wave+.26)*pow(w,1.7),d.x*angle*w+amp*.34*cos(wave)*w*w);
 }
 w=clamp((w-.12)/.88,0.,1.);
 float lag=uMotion.y;
 if(uKind==2){
  float k=clamp((d.x-26.)/14.,-4.,4.);
  lag+=.38*(2./(1.+exp(-2.*k))-1.);
 }
 float wave=uMotion.x*a-lag-uMore.z*w+.22*sin(a+lag);
 float move=(1.+.10*sin(a-1.2))*(sin(wave)+uMore.x*sin(3.*a-lag-1.1*w+.67));
 angle=uMotion.z*.78*move;
 vec2 delta=vec2(-d.y*angle*pow(w,1.25)+amp*sin(wave+.34)*pow(w,1.72),
 d.x*angle*pow(w,1.25)+amp*uMore.y*sin(wave+.95)*pow(w,1.9));
 return clamp(delta*uGain,vec2(-18.2,-13.2),vec2(18.2,13.2));
}
float eyelid(vec2 p){
 vec3 curve=uEye[0].yzw;
 for(int i=0;i<7;i++){
  vec4 lo=uEye[i], hi=uEye[i+1];
  if(p.x>=lo.x)curve=mix(lo.yzw,hi.yzw,clamp((p.x-lo.x)/(hi.x-lo.x),0.,1.));
 }
 float top=curve.x,bot=curve.y,crease=curve.z;
 float x=uBlink*clamp((p.x-uEye[0].x)/3.,0.,1.)*clamp((uEye[7].x-p.x)/3.,0.,1.);
 float upper=mix(top,crease-1.8,x);
 float lower=max(upper+.82,mix(bot,crease+1.24,x));
 float y0=top-7.,y1=bot+6.6;
 if(p.y<y0||p.y>y1)return p.y;
 if(p.y<upper)return y0+(p.y-y0)*(top-y0)/max(upper-y0,.1);
 if(p.y>lower)return bot+(p.y-lower)*(y1-bot)/max(y1-lower,.1);
 float y=top+(p.y-upper)*(bot-top)/max(lower-upper,.1);
 return mix(y,min(y,top+3.7),clamp((x-.78)/.22,0.,1.));
}
uniform vec2 uSize;
void main(){
 vec2 pos=vPosition;
 if(uKind==5)pos.y=eyelid(pos);
 if(uKind>0&&uKind<5)pos-=displaced(pos-uPivot);
 vec2 local=pos-uOrigin;
 if(any(lessThan(local,vec2(0.)))||any(greaterThanEqual(local,uSize)))discard;
 vec2 uv=(uAtlas+clamp(local,vec2(.5),uSize-vec2(.5)))/uTexDim;
 gl_FragColor=texture2D(uTex,uv);
}`;
const load=src=>new Promise((resolve,reject)=>{
 const im=new Image();im.decoding='async';im.onload=()=>resolve(im);im.onerror=()=>reject(Error('U atlas'));im.src=src;
});
function makeRenderer(gl,img){
 const prefix=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision?'precision highp float;':'precision mediump float;';
 function compile(kind,src){
  const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(error)}
  return s;
 }
 const vary=src=>src.replace('varying vec2','varying '+(prefix.includes('highp')?'highp':'mediump')+' vec2');
 const vs=compile(gl.VERTEX_SHADER,vary(V)),fs=compile(gl.FRAGMENT_SHADER,prefix+vary(F)),pr=gl.createProgram();
 gl.attachShader(pr,vs);gl.attachShader(pr,fs);gl.linkProgram(pr);
 gl.deleteShader(vs);gl.deleteShader(fs);
 if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
 gl.useProgram(pr);
 const u=Object.fromEntries(['uRect','uTex','uTexDim','uAtlas','uOrigin','uPivot','uGain','uMotion','uMore','uEye[0]','uTime','uBlink','uKind','uSize'].map(k=>[k,gl.getUniformLocation(pr,k)]));
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
 const attr=gl.getAttribLocation(pr,'aUnit');gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
 const tex=img.map(im=>{
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
  return t;
 });
 if(gl.getError()!==gl.NO_ERROR)throw Error('U texture allocation');
 gl.clearColor(0,0,0,0);gl.uniform1i(u.uTex,0);
 gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 const textures=(i)=>{gl.bindTexture(gl.TEXTURE_2D,tex[i]);gl.uniform2f(u.uTexDim,img[i].width,img[i].height)};
 function region(x,y,w,h,ax=x,ay=y){
  gl.uniform4f(u.uRect,x,y,w,h);gl.uniform2f(u.uOrigin,x,y);
  gl.uniform2f(u.uAtlas,ax,ay);gl.uniform2f(u.uSize,w,h);
 }
 const layers=parts.map((p,i)=>{
  const [ax,ay,w,h,x,y,px,py,bend,travel]=p;
  const [rate,lag,bb,aa,minor,vertical,delay]=partSettings[i]||[0,i===7?1.25:1.42,1,1,0,0,0];
  const radius=Math.hypot(Math.max(Math.abs(px-x),Math.abs(px-x-w)),Math.max(Math.abs(py-y),Math.abs(py-y-h)));
  return {ax,ay,w,h,x,y,px,py,kind:i===2?3:i===1?2:i>=7?4:1,gain:visualGain[i]||[1,1],
   motion:[rate,lag,bend*bb,travel*1.85*aa],more:[minor,vertical,delay,radius]};
 });
 const lidNodes=eyes.map(e=>new Float32Array(e.nodes));
 return (phase,blink)=>{
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.disable(gl.BLEND);
  textures(0);
  gl.uniform1i(u.uKind,0);region(0,0,WIDTH,HEIGHT);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  if(blink>0){
   gl.uniform1i(u.uKind,5);gl.uniform1f(u.uBlink,blink);
   eyes.forEach((e,i)=>{region(...e.rect);gl.uniform4fv(u['uEye[0]'],lidNodes[i]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)});
  }
  textures(1);gl.enable(gl.BLEND);gl.uniform1f(u.uTime,phase);
  for(const l of layers){
   region(l.x,l.y,l.w,l.h,l.ax,l.ay);gl.uniform1i(u.uKind,l.kind);
   gl.uniform2f(u.uPivot,l.px,l.py);gl.uniform2fv(u.uGain,l.gain);
   gl.uniform4fv(u.uMotion,l.motion);gl.uniform4fv(u.uMore,l.more);
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
 };
}
let running=0,token=0,gl,renderer,loading=false,failed=false,assets,blink,start;
function staticArt(state){
 fallback.style.visibility='';canvas.style.visibility='hidden';terminal.dataset.uIdle=state;
}
function stop(){
 token++;
 if(running)cancelAnimationFrame(running);
 running=0;loading=false;
 staticArt(terminal.hidden?'hidden':'static');
}
function eligible(){return !terminal.hidden&&!document.hidden&&!reduced.matches&&!failed}
async function sync(){
 if(!eligible()){stop();return}
 if(loading||running)return;
 const id=++token;loading=true;
 try{
  if(!renderer){
   gl=gl||canvas.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:true,depth:false,stencil:false,powerPreference:'low-power'});
   if(!gl)throw Error('WebGL unavailable');
   if(!assets)assets=Promise.all(['u-body.png','u-motion.png'].map(n=>load('assets/terminal-idle/'+n)));
   const img=await assets;
   if(id!==token||!eligible())return;
   renderer=makeRenderer(gl,img);
  }
  if(id!==token||!eligible())return;
  blink=createBlink();start=performance.now();
  function frame(ts){
   running=0;
   if(id!==token||!eligible()){if(id===token)stop();return}
   const t=Math.max(0,(ts-start)/1000);
   renderer(t%6/6*TAU,blink.at(t));
   if(terminal.dataset.uIdle!=='active'){
    canvas.style.visibility='visible';fallback.style.visibility='hidden';terminal.dataset.uIdle='active';
   }
   running=requestAnimationFrame(frame);
  }
  running=requestAnimationFrame(frame);
 }catch(e){
  if(id===token){failed=true;staticArt('static');console.info('U idle uses static portrait:',e.message)}
 }finally{if(id===token)loading=false}
}
canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();failed=true;renderer=null;stop()});
canvas.addEventListener('webglcontextrestored',()=>{failed=false;sync()});
new MutationObserver(sync).observe(terminal,{attributes:true,attributeFilter:['hidden']});
document.addEventListener('visibilitychange',sync);
reduced.addEventListener('change',sync);
sync();
})();
