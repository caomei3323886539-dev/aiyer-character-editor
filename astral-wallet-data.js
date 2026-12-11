(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralWalletData=api})(globalThis,function(){
'use strict';
const amount=/^(0|[1-9][0-9]{0,14})$/, delta=/^-?[1-9][0-9]{0,14}$/;
const currency=new Set(['inmana','starstone']),reason=new Set(['award','spend','adjustment']);
function parse(x){
 if(x?.schema!==1||!x.balances||!Array.isArray(x.entries)||x.entries.length>20)throw Error('INVALID_WALLET');
 const {inmana,starstone}=x.balances;
 if(typeof inmana!=='string'||!amount.test(inmana)||typeof starstone!=='string'||!amount.test(starstone))throw Error('INVALID_WALLET');
 return {schema:1,balances:{inmana,starstone},entries:x.entries.map(e=>{
  if(!e||!currency.has(e.currency)||!reason.has(e.reason)||typeof e.delta!=='string'||!delta.test(e.delta)||
     (e.reason==='award'&&e.delta[0]==='-')||(e.reason==='spend'&&e.delta[0]!=='-')||
     typeof e.createdAt!=='string'||e.createdAt.length>40||!/^\d{4}-\d{2}-\d{2}T/.test(e.createdAt)||!Number.isFinite(Date.parse(e.createdAt)))throw Error('INVALID_WALLET');
  return {currency:e.currency,delta:e.delta,reason:e.reason,createdAt:e.createdAt}
 })};
}
return Object.freeze({parse});
});
