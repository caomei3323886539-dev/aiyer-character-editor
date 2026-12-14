import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url),D=require('../astral-character-deployer.js'),P=require('../astral-character-protocol.js');
const portrait='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS2sAAAAASUVORK5CYII=';
const char={id:'fixture-acp',name:'测试角色',characterType:'general',race:'人类族',role:'输出',element:'火',portrait,skills:Array.from({length:4},(_,i)=>({name:'技能'+i,effect:'造成100点火元素伤害',cost:'0',cooldown:'0'})),combat:{level:1,numericDesign:{stats:{hp:{base:6000}}}},equipment:{},extra:{keep:true}};
const options={probe:async()=>({width:1,height:1}),settlement:{snapshot:()=>({base:{hp:6000,mp:100,attack:1200,defense:300,speed:120},advanced:{}})}};
const storage=(initial=null)=>{let raw=initial,writes=0,fail=false;return {getItem:k=>{assert.equal(k,D.KEY);return raw},setItem(k,v){assert.equal(k,D.KEY);if(fail)throw Error('quota');writes++;raw=v},get raw(){return raw},get writes(){return writes},fail(){fail=true},edit(f){const x=JSON.parse(raw);f(x);raw=JSON.stringify(x)}}};
async function receipt(c=char,r=1){return D.verify(await D.create(c,r,options),options)}
test('single package, original ID and both checksums verified locally',async()=>{const p=await D.create(P.encode(char),1,options);assert.equal(p.manifest.minAndroidBuild,153);assert.equal(p.manifest.characterId,char.id);assert.equal(p.character.list[0].portrait,portrait);assert.deepEqual(P.decode(p.character).record,char);assert.equal((await D.verify(p,options)).revision,1);for(const x of [{...p,manifest:{...p.manifest,portraitSha256:'0'.repeat(64)}},{...p,manifest:{...p.manifest,characterId:'foreign'}},{...p,manifest:{...p.manifest,schema:2}},{...p,character:P.encode({...char,name:'changed'})}])await assert.rejects(()=>D.verify(x,options));await assert.rejects(()=>D.create(char,0,options));await assert.rejects(()=>D.verify(p,{...options,probe:async()=>{throw Error('decode')}}))});
test('no package creation or verification for blocked combat',async()=>{const c=structuredClone(char);c.skills[1].effect='召唤不受支持的单位';await assert.rejects(()=>D.create(c,1,options),/预检阻断/);const p=await D.create(char,1,options);await assert.rejects(()=>D.verify(p,{...options,settlement:{snapshot:()=>({base:{hp:'—'}})}}),/重新预检/)});
test('new registration, no write before commit, duplicate package no-op and rollback',async()=>{const s=storage(),v=await receipt(),t=await D.reviewInstall(s,v);assert.equal(t.action,'install');assert.equal(s.writes,0);D.commit(t);assert.equal(s.writes,1);assert.deepEqual(JSON.parse(s.raw).list,[char]);assert.equal(JSON.parse(s.raw).active,char.id);assert.equal((await D.reviewInstall(s,v)).action,'unchanged');assert.equal(s.writes,1);assert.throws(()=>D.commit(t));const undo=await D.reviewRollback(s);assert.equal(undo.restoresPrevious,false);D.commit(undo);assert.deepEqual(JSON.parse(s.raw).list,[]);await assert.rejects(()=>D.reviewRollback(s))});
test('update existing exact ID preserves unrelated records, previous version restored on undo',async()=>{const other={id:'other',name:'其他'},s=storage(JSON.stringify({list:[other,{...char,name:'本地旧版'}],active:'other',customField:7}));const t=await D.reviewInstall(s,await receipt(char,1));assert.equal(t.action,'update');D.commit(t);const newer={...char,name:'修订版',combat:{...char.combat,level:2}};const u=await D.reviewInstall(s,await receipt(newer,2));assert.equal(u.previousRevision,1);D.commit(u);assert.deepEqual(JSON.parse(s.raw).list,[other,newer]);assert.equal(JSON.parse(s.raw).customField,7);await assert.rejects(async()=>D.reviewInstall(s,await receipt(char,1)),/版本不高于/);const back=await D.reviewRollback(s);D.commit(back);assert.deepEqual(JSON.parse(s.raw).list,[other,char]);assert.equal((await D.reviewInstall(s,await receipt(char,1))).action,'unchanged')});
test('stale confirmation, corrupt store, quota failure and post-install edits fail closed',async()=>{const v=await receipt(),s=storage(JSON.stringify({list:[],active:''})),t=await D.reviewInstall(s,v);s.edit(d=>d.other=1);assert.throws(()=>D.commit(t),/确认期间/);assert.equal(s.writes,0);const q=storage(),p=await D.reviewInstall(q,v);q.fail();assert.throws(()=>D.commit(p),/quota/);assert.equal(q.raw,null);await assert.rejects(()=>D.reviewInstall(storage('bad'),v));await assert.rejects(()=>D.reviewInstall(storage(JSON.stringify({list:[char,char]})),v));const ok=storage();D.commit(await D.reviewInstall(ok,v));ok.edit(d=>d.list[0].combat.level=99);await assert.rejects(()=>D.reviewRollback(ok),/已被修改/);await assert.rejects(()=>D.reviewInstall(ok,v),/本地档案已变更/);assert.equal(JSON.parse(ok.raw).list[0].combat.level,99);await assert.rejects(()=>D.reviewInstall(ok,{}))});
test('Android keeps JSON import and web keeps developer package export',()=>{const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),e=get('android-character-editor.js'),h=get('android-landscape.html'),web=get('astral-character-express.html'),ui=get('astral-character-express-ui.js'),sw=get('service-worker.js');assert.doesNotMatch(e,/\.reviewInstall\(|\.reviewRollback\(/);assert.match(e,/AstralCharacterProtocol\.decode\(raw\)/);assert.ok(h.includes('astral-character-deployer.js'));assert.ok(web.includes('id="package"'));assert.ok(ui.includes('.acp.json'));assert.ok(sw.includes('astral-character-deployer.js'))});

test('quick JSON installs without an exported package; trial and ID conflicts do not write',async()=>{
 const s=storage(JSON.stringify({list:[{...char,id:'unchanged-other'}],active:'unchanged-other',customField:7}));
 const type=await D.prepareQuick(s,char,options);
 assert.equal(type.kind,'new');assert.equal(s.writes,0);assert.deepEqual(type.record,char);
 D.commit(type.ticket);assert.equal(s.writes,1);
 const newer={...char,name:'试战新稿'};
 const existing=await D.prepareQuick(s,newer,options);
 assert.equal(existing.kind,'existing');assert.equal(existing.ticket,undefined);assert.equal(existing.record.name,'试战新稿');
 assert.equal(s.writes,1);assert.equal(JSON.parse(s.raw).list[1].name,char.name);assert.equal(JSON.parse(s.raw).customField,7);
 D.commit(await D.reviewRollback(s));assert.deepEqual(JSON.parse(s.raw).list.map(c=>c.id),['unchanged-other']);
});
test('quick route keeps preflight, optional art, quota and concurrent write protections',async()=>{
 const s=storage(),c={...char,portrait:''};
 const withArt=await D.prepareQuick(s,c,{...options,portrait});assert.equal(withArt.record.portrait,portrait);assert.equal(c.portrait,'');
 const blocked=await D.prepareQuick(s,{...char,skills:[]},options);assert.equal(blocked.kind,'blocked');assert.equal(blocked.ticket,undefined);
 const quota=storage();const q=await D.prepareQuick(quota,char,options);quota.fail();assert.throws(()=>D.commit(q.ticket),/quota/);assert.equal(quota.raw,null);
 const racing=storage(JSON.stringify({list:[],active:''}));const r=await D.prepareQuick(racing,char,options);racing.edit(d=>d.list.push({...char,name:'racer'}));
 assert.throws(()=>D.commit(r.ticket),/确认期间/);assert.equal(racing.writes,0);
});
test('quick trial mounts APB using the chosen character without a reward callback',()=>{
 const workspace=readFileSync(new URL('../android-workspace.js',import.meta.url),'utf8');
 const editor=readFileSync(new URL('../android-character-editor.js',import.meta.url),'utf8');
 const branch=workspace.slice(workspace.indexOf("if(section==='角色试战')"),workspace.indexOf("if(section==='讨伐')"));
 assert.match(branch,/read:\(\)=>\[character\]/);assert.match(branch,/reward:0/);assert.doesNotMatch(branch,/onResult|localStorage|\.save\(/);
 assert.doesNotMatch(editor,/prepareQuick|确认实装并试战|不保存直接试战/);
});
