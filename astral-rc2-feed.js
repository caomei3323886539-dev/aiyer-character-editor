/* RC2 test feed only. No production credentials, no writes to actual character library. */
(function(root,factory){const n=typeof module==='object'&&module.exports;const api=factory(n?require('./astral-equipment-update.js'):root.AstralEquipmentUpdate,n?require('./astral-equipment-version.js'):root.AstralEquipmentVersion,n?require('./astral-equipment-library.js'):root.AstralEquipmentLibrary);if(n)module.exports=api;else root.AstralRC2Feed=api})(globalThis,function(U,V,L){
'use strict';
const prefix='https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/ael-rc2-public-fixture/';
const keys=['policy','base','publicKeySpki','fingerprint'];
async function validate(c,fingerprint){if(!c||Object.keys(c).length!==keys.length||!keys.every(k=>Object.hasOwn(c,k))||c.policy!=='astral-rc2-test-feed-v1'||typeof c.base!=='string'||!c.base.startsWith(prefix)||!/^runs\/[0-9]+-[0-9]+\/feed\/$/.test(c.base.slice(prefix.length))||typeof c.publicKeySpki!=='string'||c.publicKeySpki.length>5500||!/^[A-Za-z0-9+/]+={0,2}$/.test(c.publicKeySpki)||typeof c.fingerprint!=='string'||!/^[0-9a-f]{64}$/.test(c.fingerprint)||c.fingerprint!==fingerprint)throw Error('隔离测试源或独立指纹无效');
 const key=Uint8Array.from(atob(c.publicKeySpki),x=>x.charCodeAt(0));const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',key)),x=>x.toString(16).padStart(2,'0')).join('');if(h!==fingerprint)throw Error('测试公钥指纹不一致');return {base:c.base,publicKeySpki:key,fingerprint:h}}
 async function run(config,fingerprint,{fetcher=fetch,androidBuild=163,onProgress=()=>{}}={}){
 const c=await validate(config,fingerprint),m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)},opts={...c,mode:'isolated',storage,fetcher,androidBuild},guard=V.create(opts),u=U.create({...opts,withdrawalGuard:guard});
 await guard.check(AbortSignal.timeout(30000));const catalog=await u.check(AbortSignal.timeout(30000));const ids=catalog.entries.map(x=>x.id).sort();if(ids.join(',')!=='rc2-test-contract,rc2-test-gear,rc2-test-weapon'||catalog.entries.some(x=>x.revision!==1||x.status!=='new'||x.name.indexOf('【隔离测试】')!==0))throw Error('测试目录不符合预期');
 const result=[];for(const e of catalog.entries){const d=await u.download(catalog,e.id,AbortSignal.timeout(60000));u.commit(await u.reviewInstall(d));result.push({id:e.id,type:e.type,revision:e.revision,bytes:e.bytes});onProgress(result.length,3)}
 if(L.inspect(storage).items.length!==3)throw Error('隔离安装结果异常');return {status:'isolated_https_pass',entries:result,realLibraryChanged:false};
 }
 return Object.freeze({validate,run});
});