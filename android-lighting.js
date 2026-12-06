/* V5.7.9: 2D environment lighting, independent of baked artwork and UI. */
(function(){
'use strict';
const profiles=Object.freeze({low:Object.freeze({ambient:0,vignette:0,bounce:0,shadow:0}),medium:Object.freeze({ambient:.055,vignette:0,bounce:0,shadow:.08}),high:Object.freeze({ambient:.085,vignette:.045,bounce:0,shadow:.14}),ultra:Object.freeze({ambient:.12,vignette:.075,bounce:.035,shadow:.22})});
function color(weights){const colors=[[196,235,255],[255,181,120],[103,153,255]],w=Array.isArray(weights)&&weights.length===3?weights:[1,0,0];return colors[0].map((_,i)=>Math.round(colors.reduce((s,c,j)=>s+c[i]*w[j],0)))}
function rgba(rgb,a){return 'rgba('+rgb.join(',')+','+a+')'}
function paint(ctx,w,h,weights,level){
 const p=profiles[level]||profiles.high;if(!p.ambient)return 0;
 const rgb=color(weights);let count=0;
 ctx.save();try{
  function gradient(x,y,r,inner,outer){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,inner);g.addColorStop(1,outer);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);count++}
  gradient(w*.28,h*.13,Math.max(w,h)*.72,rgba(rgb,p.ambient),rgba(rgb,0));
  if(p.vignette){const r=Math.hypot(w,h)*.56,g=ctx.createRadialGradient(w/2,h/2,r*.42,w/2,h/2,r);g.addColorStop(0,'rgba(12,32,65,0)');g.addColorStop(1,rgba([12,32,65],p.vignette));ctx.fillStyle=g;ctx.fillRect(0,0,w,h);count++}
  if(p.bounce)gradient(w*.82,h*.88,Math.max(w,h)*.62,rgba(rgb,p.bounce),rgba(rgb,0));
 }finally{ctx.restore()}return count
}
function portraitShadow(weights,level){const p=profiles[level]||profiles.high;if(!p.shadow)return 'none';const rgb=color(weights);return 'drop-shadow(0 3px 7px '+rgba([16,36,68],p.shadow)+') drop-shadow(0 0 5px '+rgba(rgb,p.shadow*.55)+')'}
const api=Object.freeze({profiles,color,paint,portraitShadow});
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}window.AstralLighting=api;
})();
