import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const read=f=>readFileSync(new URL('../'+f,import.meta.url));
const require=createRequire(import.meta.url);
const {record,visible,gearInfo,metric,TABS,STATS}=require('../android-character-roster.js');
test('verified ordered tabs and attributes match the confirmed profile',()=>{
 assert.deepEqual(TABS.map(x=>x[1]),['详情','养成','技能','天赋','魔装','羁绊']);
 assert.deepEqual(STATS.map(x=>x[1]),['生命','魔力','攻击','防御','速度']);
});
test('roster includes archived characters without portraits and reads companion identity safely',()=>{
 const general={id:'g',name:'斯蕾缇娅',affiliation:'神之谷',combat:{level:90},rarity:5,role:'输出'};
 const comp={id:'c',characterType:'companion',name:'旧名',portrait:'data:image/png;base64,aaa',companionProfile472:{name:'奈尔',astralPortraitRemoved:true,position:'辅助',element:'木'}};
 const bad={id:'x',portrait:'javascript:alert(1)'};
 const before=JSON.stringify([general,comp,bad]), rec=[general,comp,bad].map(record);
 assert.equal(rec[0].region,'神之谷');assert.equal(rec[0].stars,5);assert.equal(rec[1].name,'奈尔');
 assert.equal(rec[1].src,'');assert.equal(rec[1].element,'草');assert.equal(rec[2].src,'');
 assert.deepEqual(visible(rec,{query:'神之谷'}).map(x=>x.id),['g']);
 assert.deepEqual(visible(rec,{favOnly:true},new Set(['c'])).map(x=>x.id),['c']);
 assert.deepEqual(visible(rec,{sort:'level',desc:false}).map(x=>x.id)[0],'g');
 assert.equal(JSON.stringify([general,comp,bad]),before);
});
test('mana observes the same settlement as Web, including equipped gear and meaningful zero',()=>{
 const context={window:{aiyerMagicSettlement340:require('../magic-settlement-v340.js')}};
 vm.runInNewContext(read('character-settlement.js').toString(),context);
 const c=record({id:'c',combat:{hp:0,mp:320},equipment:{magicGear:{items:{attack:{name:'石',crestAffixes300:[{key:'mp',unit:'',value:30}]},speed:{name:'未装备',equipped:false,crestAffixes300:[{key:'mp',unit:'',value:70}]}}}}});
 assert.equal(metric(c,'mp',context.window.aiyerSettlement350),'350');assert.equal(metric(c,'hp',context.window.aiyerSettlement350),'0');assert.equal(metric(c,'speed',context.window.aiyerSettlement350),'—');
 assert.equal(gearInfo(c,'attack').rows.length,1);assert.equal(gearInfo(c,'speed').equipped,false);
 assert.equal(metric(record({id:'b',characterType:'companion',companionProfile472:{numericDesign840:{stats:{mp:{base:245}}}}}),'mp',context.window.aiyerSettlement350),245);
});
test('roster asset manifest verifies PNG format, dimensions, alpha type and exact bytes',()=>{
 const base='assets/character-roster-v1/',m=JSON.parse(read(base+'manifest.json'));assert.equal(m.files.length,21);
 for(const f of m.files){
  const b=read(base+f.name);assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(b.readUInt32BE(16),f.width);assert.equal(b.readUInt32BE(20),f.height);
  assert.equal(b[25]===6,f.alpha);assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);
 }
});
test('Android attribute and growth settlement stays identical to the Web source',()=>{
 const html=read('index.html').toString(),android=read('character-settlement.js').toString();
 const main=html.match(/<script>\n(window.aiyerSettlement350=Object.freeze\(\{[\s\S]+?\n\}\);)\n<\/script>/)[1];
 const race=html.match(/<script id="astral881-racial-bonus">\n([\s\S]+?)\n<\/script>/)[1];
 const growth=html.slice(html.indexOf('function growthGain833('),html.indexOf('function compareProfiles834('));
 assert.equal(android.slice(android.indexOf('\n')+1),main+'\n'+race+'\n(function(){\n'+growth+'})();\n');
});
test('roster corners stay fixed and title and back button share safe-area layout',()=>{
 const css=read('android-character-roster.css').toString();
 assert.match(css,/\.acr-head\{[^}]*padding-left:var\(--acr-head-inset\)[^}]*grid-template-columns:var\(--acr-back-size\)/);
 assert.match(css,/--acr-head-inset:max\(2vw,var\(--acr-device-inset-left,env\(safe-area-inset-left,0px\)\)\)/);
 assert.match(css,/\.acr-roster-panel::before\{[^}]*border-image:[^}]*48 fill stretch/);
 assert.doesNotMatch(css,/\.acr-roster::before\{[^}]*filter:\s*blur/);
});
test('only the roster filter and favorite toolbar buttons use the four dedicated PNGs',()=>{
 const manifest=JSON.parse(read('assets/character-roster-v1/manifest.json'));
 assert.deepEqual(manifest.files.filter(f=>/^toolbar-(filter|favorite)-/.test(f.name)).map(f=>[f.name,f.width,f.height,f.alpha]),[
  ['toolbar-favorite-active.png',512,512,true],['toolbar-favorite-default.png',512,512,true],
  ['toolbar-filter-active.png',512,512,true],['toolbar-filter-default.png',512,512,true]
 ]);
 const js=read('android-character-roster.js').toString(),css=read('android-character-roster.css').toString();
 assert.match(js,/toolbarPill\(tools,'常用'/);assert.match(js,/toolbarPill\(tools,'筛选'/);assert.match(js,/button\(sheet,'acr-detail-fav glass-heart','常用',[\s\S]+?toggleFavorite\(c\)/);
 assert.match(read('character-glass.css').toString(),/\.glass-heart\[aria-pressed=true\]/);
 assert.match(js,/showFilters:false/);
 assert.match(js,/favOnly:false/);
 assert.match(css,/\[aria-pressed=true\] \.acr-tool-active/);assert.match(css,/\[aria-expanded=true\] \.acr-tool-active/);
});
test('character selector reuses the roster filter artwork rather than shipping copies',()=>{
 const {FILTER_ART}=require('../android-character-selector.js');
 assert.deepEqual(FILTER_ART,{
  default:'assets/character-roster-v1/toolbar-filter-default.png',
  active:'assets/character-roster-v1/toolbar-filter-active.png'
 });
 for(const src of Object.values(FILTER_ART)){
  const b=read(src);assert.equal(b.readUInt32BE(16),512);assert.equal(b.readUInt32BE(20),512);assert.equal(b[25],6);
 }
 const js=read('android-character-selector.js').toString();
 assert.match(js,/syncFilterIcon\(false\)/);assert.match(js,/if\(key==='filter'\)syncFilterIcon\(!panel.hidden\)/);
});
test('approved level badge is a shared 512 px RGBA PNG visible only for level sort',()=>{
 const {LEVEL_ART}=require('../android-character-selector.js');
 assert.equal(LEVEL_ART,'assets/character-roster-v1/toolbar-level.png');
 const b=read(LEVEL_ART);assert.equal(b.readUInt32BE(16),512);assert.equal(b.readUInt32BE(20),512);assert.equal(b[25],6);
 const js=read('android-character-roster.js').toString(),selector=read('android-character-selector.js').toString();
 assert.match(js,/ROOT\+'toolbar-level.png'/);assert.match(js,/levelIcon.hidden=!isLevel/);
 assert.match(selector,/levelIcon.src=LEVEL_ART/);assert.match(selector,/levelIcon.hidden=value!=='level'/);
});
test('local roster puts art and metadata in different rows; profile groups identity and pane',()=>{
 const js=read('android-character-roster.js').toString(),css=read('astral-sun-systems.css').toString();
 assert.match(js,/'span',layout,'acr-card-tags'[\s\S]+?'span',layout,'acr-card-media'[\s\S]+?'span',layout,'acr-card-caption'/);
 assert.match(js,/'div',body,'acr-profile-sheet'[\s\S]+?'div',sheet,'acr-identity'[\s\S]+?'div',sheet,'acr-detail-pane'/);
 assert.match(css,/\.acr-card-layout\{[^}]*grid-template-rows:auto minmax\(0,1fr\) auto/);
 assert.doesNotMatch(css,/\.acr-card::after/);
 assert.match(css,/\.acr-profile-sheet\{[^}]*grid-template-rows:auto minmax\(0,1fr\) auto/);
});
test('profile home uses its own transparent raster rather than the lobby navigation artwork',()=>{
 const js=read('android-character-roster.js').toString();
 const art=read('assets/suntrack-profile/home.png');
 assert.match(js,/AstralFourChrome\?\.enhance\(head,\(\)=>state\.api\.home\(\)\)/);
 assert.doesNotMatch(js,/assets\/navigation\/lobby\.png/);
 assert.equal(art.readUInt32BE(16),752);assert.equal(art.readUInt32BE(20),336);assert.equal(art[25],6);
 assert.match(read('service-worker.js').toString(),/\.\/assets\/suntrack-profile\/home\.png/);
});
