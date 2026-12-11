const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=p=>fs.readFileSync(p,'utf8');
test('recruit is informational: both pulls are disabled, no transactional APIs or persistence',()=>{
 const html=src('astral-recruit.html'), js=src('astral-recruit.js');
 assert.equal([...html.matchAll(/<button[^>]+class="recruit-pull[^"]*"[^>]+disabled[^>]*>/g)].length,2);
 assert.doesNotMatch(js,/fetch\(|WebSocket\(|localStorage|sessionStorage|indexedDB|sendBeacon|Math\.random/);
 assert.match(html,/招募尚未开放/);
 assert.match(html,/role="tablist"/);
 assert.match(html,/id="recruitDetails"/);
});
test('Android nav uses the approved six-item order, single recruit entry and separate U phone',()=>{
 const html=src('android-landscape.html');
 assert.ok(html.includes("['星辉大厅','角色','背包','武器系统','契约物','招募']"));
 assert.match(html,/b.id='recruitOpen'.+window.AstralRecruit.open/);
 assert.match(src('android-recruit-entry.js'),/frame.src='astral-recruit.html'/);
 assert.match(html,/#terminalOpen\{[^}]*grid-column:8/);
 assert.doesNotMatch(src('android-lobby-topbar.js'),/astralOpenRecruit|astral-recruit\.html/);
 assert.match(src('navigation800.js'),/role-recruit/);
 for(const p of ['invitation.png','star-court.png']){
  const b=fs.readFileSync('assets/recruitment/'+p);
  assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  if(p==='invitation.png'){assert.equal(b.readUInt32BE(16),512);assert.equal(b.readUInt32BE(20),512);assert.equal(b[25],6)}
 }
});

test('PWA keeps recruit and official catalog navigations out of the index cache',()=>{
 const sw=src('service-worker.js');
 for(const file of ['astral-recruit.html','astral-official-catalog.html'])assert.ok(sw.includes("endsWith('/"+file+"')?'./"+file+"'"));
 for(const file of ['astral-recruit.js','astral-recruit.css','invitation.png','star-court.png'])assert.ok(sw.split("self.addEventListener('install'")[0].includes(file));
});
