const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=p=>fs.readFileSync(p,'utf8');
test('recruit is informational: both pulls are disabled, no transactional APIs or persistence',()=>{
 const html=src('astral-recruit.html'), js=src('astral-recruit.js');
 assert.equal([...html.matchAll(/<button[^>]+class="recruit-pull[^"]*"[^>]+disabled[^>]*>/g)].length,2);
 assert.deepEqual([...js.matchAll(/fetch\('([^']+)'/g)].map(match=>match[1]),['assets/recruitment/season-one.json']);
 assert.doesNotMatch(js,/WebSocket\(|localStorage|sessionStorage|indexedDB|sendBeacon|Math\.random/);
 assert.match(html,/招募尚未开放/);
 assert.match(html,/role="tablist"/);
 assert.match(html,/id="recruitDetails"/);
});
test('Android nav uses the confirmed lobby navigation keeps a single recruit entry and access to U without character editing',()=>{
 const html=src('android-landscape.html');
 assert.ok(html.includes("['星辉大厅','角色','背包','武器系统','契约物','招募']"));
 assert.match(html,/b.id='recruitOpen'.+window.AstralRecruit.open/);
 assert.match(src('android-recruit-entry.js'),/frame.src='astral-recruit.html'/);
 assert.match(src('android-lobby-orbit.css'),/grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
 assert.doesNotMatch(src('android-lobby-orbit.js'),/openWorkspace\('世界记录'\)/);
 assert.match(src('android-terminal.js'),/\['世界记录','world','世界记录'\]/);
 assert.doesNotMatch(src('android-lobby-orbit.js'),/openWorkspace\('角色编辑'\)/);
 assert.match(src('astral-recruit.js'),/tabs.find\(tab=>tab.id===location.hash.slice\(1\)\)/);
 assert.doesNotMatch(src('android-lobby-topbar.js'),/astralOpenRecruit|astral-recruit\.html/);
 assert.match(src('navigation800.js'),/role-recruit/);
 for(const p of ['invitation.png']){
  const b=fs.readFileSync('assets/recruitment/'+p);
  assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  if(p==='invitation.png'){assert.equal(b.readUInt32BE(16),512);assert.equal(b.readUInt32BE(20),512);assert.equal(b[25],6)}
 }
});

test('PWA keeps recruit and official catalog navigations out of the index cache',()=>{
 const sw=src('service-worker.js');
 for(const file of ['astral-recruit.html','astral-official-catalog.html'])assert.ok(sw.includes("endsWith('/"+file+"')?'./"+file+"'"));
 for(const file of ['astral-recruit.js','astral-recruit.css','invitation.png'])assert.ok(sw.split("self.addEventListener('install'")[0].includes(file));
});

test('Star Orbit uses three independent offline banner assets and distinct stationery',()=>{
 const page=src('astral-recruit.html'),css=src('astral-recruit.css'),sw=src('service-worker.js');
 const tabs=[...page.matchAll(/<button [^>]*role="tab"[^>]*>\s*<img src="([^"]+)"[^>]*><span>([^<]+)<\/span>/g)];
 assert.deepEqual(tabs.map(m=>m[2]),['自天穹之上的神女之音','月下秘卷的灵魂回响','群星来信']);
 assert.equal(new Set(tabs.map(m=>m[1])).size,3);
 assert.equal(tabs.filter(m=>m[0].includes('aria-selected="true"')).length,1);
 const papers=[...page.matchAll(/class="paper" src="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(papers,['assets/recruitment/startrack/envelope-single.png','assets/recruitment/startrack/envelope-double.png']);
 assert.notDeepEqual(fs.readFileSync(papers[0]),fs.readFileSync(papers[1]));
 assert.match(css,/prefers-reduced-motion/);
 for(const path of [...tabs.map(m=>m[1]),...papers,'assets/suntrack-systems/star.png']){
  const png=fs.readFileSync(path);
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  if(tabs.some(m=>m[1]===path))assert.ok(png.readUInt32BE(16)/png.readUInt32BE(20)>1.7);
  assert.ok(sw.includes("'./"+path+"'")||sw.includes("'"+path.split('/').pop().split('.')[0]+"'"));
 }
 assert.doesNotMatch(page,/1,268,500|8,640|42\s*\/\s*100|剩余\s*10\s*天|概率提升/);
});

test('recruit never ships retired banners or reverts to old chroming',()=>{
 const retired=['recruitment/star-court.png','system-ui-v2/clearblue-recruit.png','system-ui-v2/star-court-approved.png'];
 for(const p of retired){
  assert.equal(fs.existsSync('assets/'+p),false,p);
  for(const file of ['astral-recruit.html','astral-recruit.js','astral-recruit.css','astral-system-ui.css','service-worker.js'])assert.equal(src(file).includes(p),false,file);
 }
 const html=src('astral-recruit.html'),shared=src('astral-system-ui.css'),js=src('astral-recruit.js');
 assert.doesNotMatch(html,/astral-system-ui\.css|data-fallback/);
 assert.doesNotMatch(shared,/recruit-/);
 assert.match(html,/class="recruit-art-empty" hidden role="status">卡面暂不可用/);
 assert.match(js,/artStatus\.hidden = ready/);
 assert.match(js,/art\.currentSrc === art\.src/);
 assert.match(src('service-worker.js'),/orbit181-clean/);
});

test('lobby rotates Slaytia, Felicia, standard using a transparent independent Felicia asset',()=>{
 const orbit=src('android-lobby-orbit.js'), page=src('astral-recruit.html');
 const pools=[...orbit.matchAll(/\{tab:'([^']+)',label:'[^']+',art:'([^']+)'\}/g)];
 assert.deepEqual(pools.map(m=>m.slice(1)),[['limitedTab','limited-slaytia.png'],['letterTab','limited-felicia.png'],['regularTab','regular-stars.png']]);
 assert.match(orbit,/CAROUSEL_MS=5000/);
 assert.match(orbit,/selectPool\(next,true\)/);
 assert.match(page,/id="letterTab"[^>]+data-hero="菲莉娅"[^>]*>\s*<img[^>]+><span>月下秘卷的灵魂回响<\/span>/);
 assert.match(src('android-recruit-entry.js'),/'letterTab'/);
 const png=fs.readFileSync('assets/lobby-recruit-carousel/limited-felicia.png');
 assert.equal(png.readUInt32BE(16),1182);
 assert.equal(png.readUInt32BE(20),502);
 assert.equal(png[25],6);
});

test('the regular pool uses its own large art without changing its carousel banner',()=>{
 const page=src('astral-recruit.html'), sw=src('service-worker.js');
 const showcase='assets/recruitment/regular-stars-showcase.webp';
 assert.ok(page.includes('id="regularTab" data-art="'+showcase+'"'));
 assert.match(page,/src="assets\/lobby-recruit-carousel\/regular-stars\.png"/);
 assert.match(src('astral-recruit.js'),/art\.src = active\.dataset\.art/);
 assert.ok(sw.includes('./'+showcase));
 const img=fs.readFileSync(showcase);
 assert.equal(img.toString('ascii',0,4),'RIFF');
 assert.equal(img.toString('ascii',8,16),'WEBPVP8L');
 assert.equal((img.readUInt32LE(21)&0x3fff)+1,1536);
 assert.equal(((img.readUInt32LE(21)>>>14)&0x3fff)+1,1024);
});

test('PWA refreshes cached recruitment config online and reuses it offline',async()=>{
 const scope='https://example.test/game/';
 let listener,response,online=true,lastOptions,value={label:'stale roster'};
 const cache={match:async()=>value,put:async(_,r)=>{value=r}};
 const vm=require('node:vm');
 vm.runInNewContext(src('service-worker.js'),{
  self:{registration:{scope},location:new URL(scope),addEventListener:(name,fn)=>{if(name==='fetch')listener=fn}},
  URL,Response,caches:{open:async()=>cache},fetch:async(_,opts)=>{
   lastOptions=opts;
   if(!online)throw Error('offline');
   return {ok:true,label:'current roster',clone(){return this}};
  }
 });
 const read=()=>{listener({request:{method:'GET',url:scope+'assets/recruitment/season-one.json'},
  respondWith:r=>{response=r}});return response};
 assert.equal((await read()).label,'current roster');
 assert.equal(lastOptions.cache,'no-cache');
 online=false;
 assert.equal((await read()).label,'current roster');
});
