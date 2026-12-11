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
test('Android lobby and Web character hub ship the independent PNG recruit entry',()=>{
 assert.match(src('android-lobby-topbar.js'),/astralOpenRecruit/);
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
