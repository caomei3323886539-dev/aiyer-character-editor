import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import vm from 'node:vm';
const get=path=>readFileSync(new URL('../'+path,import.meta.url));

test('star terrace ships a clean scene and distinct transparent icons',()=>{
  const keys=['lobby','character','backpack','weapon','contract','recruit','terminal','switch','mail','settings','slaytia','four-view','four-full'];
  const js=get('android-lobby-orbit.js').toString();
  new vm.Script(js);
  let bytes=0;
  for(const slot of keys){
    const asset=get('assets/lobby-suntrack/'+slot+'.png');
    assert.equal(asset.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.ok(asset.readUInt32BE(16)>0 && asset.readUInt32BE(20)>0,slot);
    if(slot!=='postcard')assert.ok(asset[25]===6||asset.includes('tRNS'),slot+' must include alpha');
    bytes+=asset.length;
  }
  for(const slot of ['lobby','character','backpack','weapon','contract','recruit','phone','news','task','calendar','star']){
    assert.equal(existsSync(new URL('../assets/lobby-orbit/'+slot+'.png',import.meta.url)),false,slot);
  }
  for(const phase of ['day','sunset','night']){
    const art=get('assets/lobby-orbit/terrace-'+phase+'.webp');
    const T=vm.createContext({module:{exports:{}}});
    vm.runInContext(get('android-texture.js').toString(),T);
    const header=art.buffer.slice(art.byteOffset,art.byteOffset+30);
    const size=T.module.exports.imageDimensions(header);
    assert.equal(size.width,1843);assert.equal(size.height,853);
    bytes+=art.length;
  }
  assert.ok(bytes < 5500000);
});
test('lobby launches without the previous rail, plates or baked-in identity',()=>{
 const html=get('android-landscape.html').toString();
 for(const m of html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(m[1]);
 for(const file of ['android-launch.js','android-workspace.js','android-landscape.html','android-lobby-topbar.js']){
  assert.doesNotMatch(get(file).toString(),/astral-nav-|\.artnav|assets\/navigation\/lobby|setArt\(identity|setArt\(panel/);
 }
 assert.match(html,/android-lobby-orbit\.css/);
 assert.match(html,/android-lobby-orbit\.js/);
 assert.match(html,/showTerrace\(\)/);
});
test('redrawn account plate exposes live nickname, level and XP',()=>{
 const js=get('android-lobby-topbar.js').toString();
 const ctx=vm.createContext({window:{},dialog:{dataset:{}},profileName:{},copy:{dataset:{}},uidText:{},profileRank:{},profileXP:{},claim:{},summary:{},level:{},nickname:{},xpText:{},bar:{style:{setProperty(k,v){this[k]=v}}},xp:{classList:{toggle(){}}},identity:{setAttribute(_key,value){this.label=value}}});
 vm.runInContext(js.slice(js.indexOf('function valueText'),js.indexOf('function compactText')),ctx);
 const paintStart=js.indexOf('let progress=');
 const paintEnd=js.indexOf('function syncAccountLevel',paintStart);
 assert.ok(paintStart>=0&&paintEnd>paintStart,'account paint fixture boundaries');
 vm.runInContext(js.slice(paintStart,paintEnd).replace(/async\s*$/, ''),ctx);
 const paint=(account,progress=null)=>{
  ctx.window.AstralAccountUI={state:()=>({account})};
  ctx.fixtureProgress=progress;
  vm.runInContext('progress=fixtureProgress;paintAccount()',ctx);
  return [ctx.level.textContent,ctx.nickname.textContent,ctx.bar.style['--progress']];
 };
 assert.deepEqual(paint({nickname:'<a>',uid:10000001},{level:8,xp:123,levelStartXp:100,nextLevelXp:150}),['Lv. 8','<a>','46%']
 ); assert.match(ctx.identity.label,/<a>/);
 assert.equal(ctx.xpText.textContent,'23 / 50');
 assert.equal(ctx.dialog.dataset.profileUid,'UID 10000001');
 assert.equal(paint({nickname:'小羽'},{level:42,xp:112200,levelStartXp:112200,nextLevelXp:null})[2],'100%');
 assert.deepEqual(paint({authority:'player',nickname:'小羽'}),['Lv. —','小羽','0%']);
 assert.deepEqual(paint(null),['Lv. —','访客','0%']);
 assert.equal(ctx.dialog.dataset.profileUid,undefined);
});

test('retired lobby artwork stays out of current assets and startup routes',()=>{
 const old=['landscape/lobby-collection.png', 'landscape/lobby-combat.png', 'landscape/lobby-data.png', 'landscape/lobby-edit.png', 'landscape/lobby-settings.png', 'landscape/lobby-switch.png', 'landscape/astral-nav-rail-v025.png', 'landscape/astral-nav-rail-v096.png', 'landscape/astral-nav-selected-v096.png', 'landscape/astral-nav-v023.png', 'lobby-topbar/identity.png', 'lobby-topbar/resource-bar.png'];
 const sources=['android-landscape.html','android-lobby-orbit.css','android-lobby-orbit.js','android-lobby-topbar.js','android-lobby-cycle.js','android-launch.js','android-workspace.js','landscape.html','service-worker.js'];
 for(const f of old){
  assert.equal(existsSync(new URL('../assets/'+f,import.meta.url)),false,f);
  for(const source of sources)assert.ok(!get(source).toString().includes(f),source+': '+f);
 }
 for(const f of ['hall_bg_day.png','hall_bg_sunset.png','hall_bg_night.png','metatelon-lobby.png'])assert.ok(get('assets/landscape/'+f).length>0,f);
});

test('terrace lighting uses real time, keeps the original fade schedule and stays independent of the portrait',()=>{
  const ctx=vm.createContext({module:{exports:{}}});
  const cycle=get('android-lobby-cycle.js').toString();
  vm.runInContext(cycle,ctx);
  const {weights,preloadPaths}=ctx.module.exports;
  const p=phase=>'assets/lobby-orbit/terrace-'+phase+'.webp';
  for(const [hour,phase] of [[12,'day'],[18,'sunset'],[23,'night']])assert.deepEqual(Array.from(preloadPaths(hour)),[p(phase)]);
  assert.deepEqual(Array.from(weights(17)),[.5,.5,0]);
  assert.deepEqual(Array.from(preloadPaths(5.5)),[p('sunset'),p('night')]);
  assert.doesNotMatch(cycle,/getElementById\('portrait'\)|orbit-default/);
  const html=get('android-landscape.html').toString();
  assert.doesNotMatch(html,/orbit-default|terrace\.png/);
  assert.doesNotMatch(html,/assets\/lobby-suntrack\/slaytia\.png/);
  assert.match(html,/hidePortrait:/);
  assert.match(html,/function showTerrace\(\)\{[\s\S]*?const img=\$\('portrait'\);img.hidden=true;img.removeAttribute\('src'\)/);
  assert.match(html,/android-lobby-cycle\.js[\s\S]*android-launch\.js/);
});

test('confirmed lobby uses separate white buttons, no legacy composite wallet plate',()=>{
 const css=get('android-four-chrome.css').toString();
 assert.match(css,/\.four-button::before\{[^}]*background:var\(--four-tile\)/);
 assert.match(css,/--four-hit:44px/);
 const lobby=get('android-lobby-topbar.js').toString();
 assert.match(lobby,/el\('button',top,'at-resource four-button astral-hud-currency'\)/);
 assert.doesNotMatch(get('android-lobby-orbit.css').toString(),/lobby-suntrack\/(?:glass-plate|nav-rail|terminal-plate)/);
});

test('startrack nav ships approved separate PNGs on every live lobby entry',()=>{
 const files=JSON.parse(get('assets/lobby-startrack-nav/manifest.json'));
 const js=get('android-lobby-orbit.js').toString(), css=get('android-lobby-orbit.css').toString();
 assert.equal(files.length,8);
 for(const {file,size} of files){
  const data=get('assets/lobby-startrack-nav/'+file);
  assert.equal(data[25],6,file);assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],size);
  if(/^(00|07)/.test(file))assert.ok(!(js+css).includes(file.slice(0,-4)));else assert.ok(js.includes(file.replace(/\.png$/,'')),file);
 }
 assert.ok(css.includes('grid-template-columns:repeat(6,minmax(0,1fr))'));
});

test('lobby displays account information without a left-side button group',()=>{
 const js=get('android-lobby-topbar.js').toString(), html=get('android-landscape.html').toString();
 assert.match(js,/el\('button',top,'at-identity'\)/);
 assert.doesNotMatch(html,/id="(?:lobbyOpenAccount|choose|rolePick)"/);
 assert.doesNotMatch(get('android-lobby-orbit.js').toString(),/four-lobby-tools/);
 const art=get('assets/lobby-account/nameplate.png');assert.deepEqual([art.readUInt32BE(16),art.readUInt32BE(20),art[25]],[1024,320,6]);
});

test('lobby HUD swaps only the approved actions and keeps live wallet and account layers',()=>{
 const text=get('android-lobby-topbar.js').toString(), css=get('android-lobby-orbit.css').toString();
 for(const [node,slot] of [['mail','mail'],['settings','settings'],['switchBoard','switch']]){
  assert.ok(text.includes(`setArt(${node},'${slot}')`));
  const art=get('assets/lobby-suntrack/'+slot+'.png');
  assert.deepEqual([art.readUInt32BE(16),art.readUInt32BE(20),art[25]],[466,376,6]);
 }
 assert.match(text,/resource\('因玛那','inmana'\),starstone=resource\('星石','starstone'\)/);
 assert.ok(text.includes('panel.dataset.wallet=icon'));
 assert.match(text,/switchBoard\.onclick=\(\)=>window\.AstralLobbyBoard\?\.open\(\)/);
 assert.match(text,/level\.textContent='Lv\. '\+rank/);
 assert.match(text,/nickname\.textContent=a\?\.nickname/);
 assert.ok(text.includes("setProperty('--progress',percent+'%')"));
 assert.ok(text.includes('actions.prepend(switchBoard)'));
 assert.ok(css.includes('repeat(3,var(--lobby-resource-width)) max-content'));
 assert.match(css, /\.at-actions\{display:flex;align-items:center;gap:clamp\(3px,\.2vw,4px\)\}/);
 assert.doesNotMatch(css,/system-top-rail\.png/);
 assert.match(text,/assets\/shared-ui\/hud-/);
 assert.doesNotMatch(css,/currency-plate|action-plate/);
 for(const key of ['currency','action'])assert.equal(existsSync(new URL('../assets/lobby-suntrack/'+key+'-plate.png',import.meta.url)),false);
});

test('lobby removes the top archive shortcut and uses matching dual wallet art',()=>{
 const js=get('android-lobby-orbit.js').toString(), css=get('android-lobby-orbit.css').toString();
 assert.doesNotMatch(js+css,/four-files|打开档案|syncCount/);
 assert.match(get('android-four-chrome.css').toString(),/astral-hud-currency::after/);
 for(const id of ['inmana','starstone']){
  const file='assets/currency/'+id+'.png', plate=get(file);
  assert.deepEqual([plate.readUInt32BE(16),plate.readUInt32BE(20),plate[25]],[512,512,6]);
  assert.ok(get('service-worker.js').toString().includes('./'+file));
  assert.ok(get('android-four-chrome.css').toString().includes(file));
 }
 assert.match(get('android-lobby-topbar.js').toString(),/panel\.onclick=\(\)=>window\.AstralWallet\?\.open\(\)/);
});

test('lobby has no hunt shortcut while U Terminal retains the hunt card',()=>{
 const lobby=get('android-lobby-orbit.js').toString()+get('android-lobby-orbit.css').toString();
 assert.doesNotMatch(lobby,/four-hunt|打开讨伐/);
 assert.match(get('android-terminal.js').toString(),/\['讨伐','hunt','讨伐'\]/);
});

test('lobby rotates the three approved recruit banners and keeps World Record in U Terminal',()=>{
 const js=get('android-lobby-orbit.js').toString(), css=get('android-lobby-orbit.css').toString();
 assert.doesNotMatch(js+css,/four-world|打开世界记录/);
 assert.match(get('android-terminal.js').toString(),/\['世界记录','world','世界记录'\]/);
 assert.match(js,/CAROUSEL_MS=5000/);
 assert.match(js,/let next=\(active\+1\)%pools\.length/);
 assert.match(js,/while\(!ready\(slides\[next\]\)\)/);
 assert.match(js,/selectPool\(next,true\)/);
 assert.deepEqual([...js.matchAll(/\{tab:'([^']+)',label:'[^']+',art:'([^']+)'\}/g)].map(p=>p.slice(1)),[
  ['limitedTab','limited-slaytia.png'],['letterTab','limited-felicia.png'],['regularTab','regular-stars.png']
 ]);
 assert.match(css,/\.four-recruit-viewport\{[^}]*overflow:hidden/);
 assert.match(css,/@keyframes four-recruit-in\{from\{transform:translateX\(100%\)\}to\{transform:translateX\(0\)\}\}/);
 assert.match(css,/@keyframes four-recruit-out\{from\{transform:translateX\(0\)\}to\{transform:translateX\(-100%\)\}\}/);
 assert.match(css,/prefers-reduced-motion:reduce\)\{\s*\.four-recruit-carousel img:is\(\.is-entering,\.is-leaving\)\{animation:none\}/);
 assert.match(js,/visibilitychange/);
 assert.match(get('android-recruit-entry.js').toString(),/'regularTab'\]\.includes\(pool\)/);
 for(const file of ['limited-slaytia.png','limited-felicia.png','regular-stars.png']){
  assert.ok(js.includes(file));
  const art=get('assets/lobby-recruit-carousel/'+file);
  const approvedSize=file==='limited-slaytia.png' ? [2206,713,6] : [1182,502,6];
  assert.deepEqual([art.readUInt32BE(16),art.readUInt32BE(20),art[25]],approvedSize);
  assert.ok(get('service-worker.js').toString().includes(file));
 }
});

test('lobby touch targets never paint rectangular WebView feedback',()=>{
 const css=get('android-lobby-orbit.css').toString(), luminous=get('android-luminous.js').toString();
 assert.match(css,/:is\(#nav button,#nav img,#portrait\)\{-webkit-tap-highlight-color:transparent\}/);
 assert.match(css,/#nav button:active\{transform:scale\(\.96\)\}/);
 assert.match(luminous,/#lobby #nav button,#lobby #portrait/);
});

test('login prompt is queued until the active page and any modal iframe are ready',()=>{
 const account=get('android-account-qa.js').toString(), html=get('android-landscape.html').toString();
 assert.match(account,/!window\.AstralTransition\?\.isBusy\(\)/);
 assert.match(account,/dialog\[open\] iframe\[data-astral-ready="false"\]/);
 assert.match(account,/requestAnimationFrame\(\(\)=>requestAnimationFrame/);
 assert.match(account,/if\(dialog\?\.open\|\|pendingOpen\)return true/);
 for(const file of ['android-recruit-entry.js','android-official-catalog-entry.js']){
  const js=get(file).toString();assert.match(js,/page\.dataset\.astralReady='false'/);assert.match(js,/addEventListener\('load',\(\)=>\{page\.dataset\.astralReady='true'\}/);
 }
 assert.doesNotMatch(html,/restorePortrait:\(\)=>\{selector\.clear\(\);chooseBoard\(''\)\}/);
 assert.doesNotMatch(html,/id="(?:lobbyOpenAccount|choose|rolePick)"/);
});
