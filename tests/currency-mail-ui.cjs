/* Run: NODE_PATH=/path/to/node_modules node tests/currency-mail-ui.cjs (jsdom 26). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<body></body>',{url:'https://example.test',runScripts:'outside-only'});
const w = dom.window,d = w.document;
w.HTMLDialogElement.prototype.showModal = function(){this.open=true};
w.HTMLDialogElement.prototype.close = function(){this.open=false};
const id = '730ce20c-7184-433d-9032-1f0451606edb';
let actor='owner', issue=true, claimed=false, walletRefresh=0, staminaClaims=0, calls=[];
w.AstralWallet={refresh:async()=>{walletRefresh++}};
w.AstralAccountUI={
 state:()=>({account:actor?{user_id:actor}:null}),
 staminaMail:async claim=>{staminaClaims+=Number(claim);return {mailId:'stamina-supply-v1',claimed:!!staminaClaims}},
 commissions:async()=>({pendingMail:0}),
 currencyMail:async ids=>{
  calls.push(ids);
  if(ids&&actor==='owner'){assert.deepEqual([...ids],[id]);claimed=true;}
  return issue&&actor==='owner'?[{id,subject:'养成补给',body:'<b>安全文本</b>',amount:2217500,claimed}]:[];
 }
};
w.eval(fs.readFileSync(path.join(__dirname,'../android-mailbox.js'),'utf8'));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const q=s=>d.querySelector(s);
const row=title=>[...d.querySelectorAll('.amb-row')].find(n=>n.textContent.includes(title));
(async()=>{
 w.AstralMailbox.open();await tick();
 assert.equal(calls[0],null);assert.equal(walletRefresh,0);
 row('养成补给').click();
 assert.match(q('.amb-reading').textContent,/因玛那/);
 assert.match(q('.amb-reading').textContent,/2,217,500/);
 assert.match(q('.amb-reading').textContent,/<b>安全文本<\/b>/);
 assert.equal(q('.amb-letter b'),null);
 q('.amb-primary').click();q('.amb-primary').click();await tick();
 assert.equal(calls.length,2);assert.equal(walletRefresh,1);assert.equal(staminaClaims,0);
 assert.equal(q('.amb-primary').disabled,true);
 assert.match(q('.amb-hint').textContent,/已领取/);
 w.AstralMailbox.back();w.AstralMailbox.open();await tick();
 row('养成补给').click();assert.equal(q('.amb-primary').disabled,true);
 actor='other';w.dispatchEvent(new w.Event('astral-account-change'));
 w.AstralMailbox.open();await tick();assert.equal(row('养成补给'),undefined);
 actor='owner';claimed=false;w.dispatchEvent(new w.Event('astral-account-change'));
 w.AstralMailbox.open();await tick();q('.amb-secondary').click();await tick();
 assert.equal(claimed,true);assert.equal(staminaClaims,1);assert.equal(walletRefresh,2);
 actor=null;w.dispatchEvent(new w.Event('astral-account-change'));w.AstralMailbox.open();await tick();
 assert.equal(row('养成补给'),undefined);
 issue=false;console.log('PASS mailbox: amount, safe rendering, single and bulk claims, repeat and account switch');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
