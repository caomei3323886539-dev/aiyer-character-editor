const assert=require('node:assert/strict');
const {weights}=require('../../android-lobby-cycle.js');
for(let minute=0;minute<1440;minute++){
 const w=weights(minute/60);
 assert.equal(w.length,3);
 assert.ok(w.every(x=>Number.isFinite(x)&&x>=0&&x<=1));
 assert.ok(Math.abs(w.reduce((a,b)=>a+b,0)-1)<1e-9);
 const next=weights((minute+1)/60);
 assert.ok(w.every((x,i)=>Math.abs(x-next[i])<.03));
}
for(const [h,w] of [[0,[0,0,1]],[6.5,[1,0,0]],[12,[1,0,0]],[17,[.5,.5,0]],[18,[0,1,0]],[20,[0,0,1]],[24,[0,0,1]]])assert.deepEqual(weights(h),w);
console.log('1440 minute samples and keyframes passed');
