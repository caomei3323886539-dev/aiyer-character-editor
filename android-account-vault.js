/* Account refresh credentials are persisted only by Android's protected vault. */
(function(root){
'use strict';
const bridge=root.AstralSessionVault;
if(!bridge||typeof bridge.postMessage!=='function'||root.top!==root)return;
const pending=new Map();
let next=0;
bridge.onmessage=({data})=>{
 let result;try{result=JSON.parse(data)}catch{return}
 const p=pending.get(result?.id);if(!p)return;
 pending.delete(result.id);clearTimeout(p.timer);
 if(result.ok===true)p.resolve(result.value??null);else p.reject(new Error('SESSION_VAULT_UNAVAILABLE'));
};
function ask(op,data={}){
 return new Promise((resolve,reject)=>{
  const id=++next;
  const timer=setTimeout(()=>{pending.delete(id);reject(new Error('SESSION_VAULT_UNAVAILABLE'))},2500);
  pending.set(id,{timer,resolve,reject});
  try{bridge.postMessage(JSON.stringify({id,op,...data}))}catch{clearTimeout(timer);pending.delete(id);reject(new Error('SESSION_VAULT_UNAVAILABLE'))}
 });
}
root.AstralAccountVault=Object.freeze({read:()=>ask('read'),save:({uid,refresh})=>ask('save',{uid,refresh}),clear:()=>ask('clear')});
})(window);
