/* V5.7.8: bounded 2D raster buffers. No device resolution or UI text scaling. */
(function(){
'use strict';
const MAX_EDGE=4096,MAX_PIXELS=8388608;
function dimensions(width,height,dpr,resolution){
 if(![width,height,dpr].every(x=>Number.isFinite(x)&&x>0))return {width:1,height:1};
 const scale=[50,75,100].includes(resolution)?resolution/100:1;
 const w=width*dpr*scale,h=height*dpr*scale;
 if(!Number.isFinite(w)||!Number.isFinite(h))return {width:1,height:1};
 const cap=Math.min(1,MAX_EDGE/w,MAX_EDGE/h,Math.sqrt(MAX_PIXELS/w/h));
 return {width:Math.max(1,Math.floor(w*cap)),height:Math.max(1,Math.floor(h*cap))}
}
function sampling(ctx,aa){
 ctx.imageSmoothingEnabled=aa!=='off';
 if(ctx.imageSmoothingEnabled)ctx.imageSmoothingQuality=aa==='low'?'low':'high';
}
function cover(iw,ih,w,h){
 const ratio=Math.max(w/iw,h/ih),sw=w/ratio,sh=h/ratio;
 return [(iw-sw)/2,(ih-sh)/2,sw,sh,0,0,w,h]
}
function paintBackground(canvas,ctx,images,weights,config,width,height,dpr){
 if(!ctx||!width||!height)return false;
 const dim=dimensions(width,height,dpr,config.resolution),w=dim.width,h=dim.height;
 if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 canvas.style.imageRendering=config.aa==='off'?'pixelated':'auto';
 ctx.setTransform(1,0,0,1,0,0);sampling(ctx,config.aa);ctx.clearRect(0,0,w,h);
 let sum=0;
 try{for(let i=0;i<images.length;i++){const weight=weights[i];if(weight<=0)continue;const img=images[i];const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;if(!iw||!ih)throw Error('背景原画尚未就绪');
  sum+=weight;ctx.globalAlpha=weight/sum;ctx.drawImage(img,...cover(iw,ih,w,h))}return sum>0}
 finally{ctx.globalAlpha=1}
}
const api=Object.freeze({MAX_EDGE,MAX_PIXELS,dimensions,sampling,cover,paintBackground});
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
window.AstralRaster=api;
})();
