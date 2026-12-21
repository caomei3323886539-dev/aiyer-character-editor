import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import news from '../android-release-news.js';
const get=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
test('accepted OTA builds and signed resources become distinct official notices',()=>{
 const {note,merge}=news;
 const a=note('client',{code:132,version:'0.17.5',notes:'第一个正式改动'},'2026.12.07',131);
 const next=note('client',{code:133,version:'0.17.5',notes:'第二个正式改动'},'2026.12.08',132);
 const r=note('resource',{version:8,modules:{art:{version:2},audio:{version:3}}},'2026.12.08',132);
 assert.equal(a.id,'official-client-132');assert.equal(next.id,'official-client-133');
 assert.equal(a.title,'客户端更新 0.17.5');
 const structured=note('client',{code:180100,version:'0.18.1',notes:'结构化构建号'},'2026.12.21',303);
 const major=note('client',{code:1000000,version:'1.0.0',notes:'正式版'},'2026.12.21',180100);
 assert.equal(structured.title,'客户端更新 0.18.1');
 assert.equal(major.title,'客户端更新 1.0.0');
 assert.equal(r.title,'独立资源更新 V8');
 assert.equal(r.content.startsWith('资源版本 V8 '),true);
 assert.match(r.content,/原画 A0002 · 音频 B0003/);
 assert.equal(r.id,'official-resource-132-8');
 assert.equal(note('client',{code:0,version:'坏版本'},'2026.12.07',131),null);
 assert.deepEqual(Array.from(merge([{id:'curated',date:'2026.12.05'}],[r,next,a,a]),x=>x.id),
  ['official-resource-132-8','official-client-133','official-client-132','curated']);
});
test('foreground probes are silent until a new update and do not activate mobile downloads',()=>{
 const root='android/app/src/main/java/com/aiyer/astralarchive/',act=get(root+'MainActivity.kt');
 assert.match(act,/if\(appForeground && !isFinishing && !isDestroyed\)updater.check\(passive=true\)/);
 assert.match(act,/appForeground=false;[\s\S]*appForeground\(false\)/);
 assert.match(act,/hasUpdateDialog\(\)/);
 const client=get(root+'AstralUpdate.kt'),res=get(root+'ResourceUpdate.kt');
 assert.ok(client.indexOf('val j=readMetadata(mode)')<client.indexOf('event("releaseMetadata"'));
 assert.match(client,/if\(!passive\)event\("checking"\)/);
 assert.match(client,/if\(passive\)"passiveOffer" else "offer"/);
 assert.match(res,/val modules=integrity.signedModules\(raw,sig\)[\s\S]*send\("resourceMetadata"/);
 assert.match(res,/entries.isEmpty\(\)&&!passive/);
 const js=get('android-update.js');
 assert.match(js,/if\(!visibleForeground\(\)\|\|!hasPendingOffer\(\)\)return/);
 assert.match(js,/shownOffers\[kind\].has\(key\)/);
 assert.match(js,/setInterval\(\(\)=>foregroundProbe\(\),180000\)/);
 assert.match(js,/recordReleaseNotice\?\.\('client',x\)/);
 assert.match(js,/recordReleaseNotice\?\.\('resource',x\)/);
 assert.match(js,/function syncNoticeFeed\(/);
});

test('saved notices keep their read IDs and curated text takes precedence',()=>{
 const client={id:'official-client-180101',title:'客户端更新 0.18.1.180101',date:'2026.12.21'};
 const resource={id:'official-resource-180101-2',title:'独立资源更新 R0002',content:'资源版本 R0002 已可检查。',date:'2026.12.20'};
 const [c,r]=news.merge([],[client,resource]);
 assert.deepEqual(c,{...client,title:'客户端更新 0.18.1'});
 assert.deepEqual(r,{...resource,title:'独立资源更新 V2',content:'资源版本 V2 已可检查。'});
 assert.equal(news.merge([client],[client])[0],client);
 assert.equal(client.title,'客户端更新 0.18.1.180101');
});
