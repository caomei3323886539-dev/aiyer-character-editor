import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const get=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
test('accepted OTA builds and signed resources become distinct official notices',()=>{
 const ctx={module:{exports:{}}};vm.runInNewContext(get('android-release-news.js'),ctx);
 const {note,merge}=ctx.module.exports;
 const a=note('client',{code:132,version:'0.17.5',notes:'第一个正式改动'},'2026.12.07',131);
 const next=note('client',{code:133,version:'0.17.5',notes:'第二个正式改动'},'2026.12.08',132);
 const r=note('resource',{version:8,modules:{art:{version:2},audio:{version:3}}},'2026.12.08',132);
 assert.equal(a.id,'official-client-132');assert.equal(next.id,'official-client-133');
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
