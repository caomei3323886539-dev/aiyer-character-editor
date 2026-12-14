import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const get=p=>readFileSync(new URL('../'+p,import.meta.url));
const context=vm.createContext({window:{}});
vm.runInContext(get('android-contract-box.js').toString(),context);
const box=context.window.AstralContractBox;
const json=x=>JSON.parse(JSON.stringify(x));

test('contract box reads actual legacy, ordinary and companion records without modifying any archives',()=>{
  const list=[{name:'桜',characterType:'general',equipment:{contract:{name:'旧记录',element:'风元素',individualSeed294:5,meetingPlace2100:'神之谷'},
    contractTypes463:{ordinary:[{level:'1'},{name:'普通',attribute:'木',owner:'主人甲'}],companion:{name:'不应显示'}}}},
    {name:'旧名',characterType:'companion',companionProfile472:{name:'新名'},equipment:{contractTypes463:{companion:{name:'伴生',element:'雷',personality2100:'活泼'}}}},
    {name:'空档案',equipment:{contract:{level:1,type:'ordinary'},contractTypes463:{ordinary:[null,false]}}}];
  const before=JSON.stringify(list);
  const items=json(box.records(list));
  assert.equal(JSON.stringify(list),before);
  assert.deepEqual(items.map(r=>[r.name,r.type,r.element,r.owner]),[['旧记录','普通契约物','风','桜'],['普通','普通契约物','草','主人甲'],['伴生','伴生物','雷','新名']]);
  assert.equal(items[0].number,'0005');assert.equal(items[0].meeting,'神之谷');
  assert.equal(items[2].personality,'活泼');assert.match(items[2].number,/^\d{4}$/);
});

test('30 cells per box, stable slot order and occupancy even when filtering',()=>{
  const items=Array.from({length:63},(_,i)=>({id:i,element:i%2?'风':''}));
  const v=box.view(items,{box:1,element:'风'});
  assert.equal(v.pages,3);assert.equal(v.occupied,30);assert.equal(v.slots.length,30);
  assert.equal(v.slots[0],null);assert.equal(v.slots[1].id,31);assert.equal(v.slots[29].id,59);
  assert.equal(box.view(items,{box:8}).occupied,3);
  assert.equal(box.view(items,{box:-1,element:'none'}).slots[0].id,0);
  const empty=box.view([]);assert.equal(empty.occupied,0);assert.equal(empty.pages,1);assert.ok(empty.slots.every(r=>r===null));
});

test('Android wires the independent page, shared navigation and small raster assets',()=>{
  const html=get('android-landscape.html').toString(),workspace=get('android-workspace.js').toString();
  assert.match(html,/href="android-contract-box.css"/);
  assert.ok(html.indexOf('src="android-contract-box.js"')<html.indexOf('src="android-workspace.js"'));
  assert.match(workspace,/AstralContractBox\.mount/);
  assert.match(workspace,/AstralContractBox\.unmount/);
  assert.match(get('android/app/src/main/java/com/aiyer/astralarchive/MainActivity.kt').toString(),/AstralContractBox\?\.back\(\)/);
  const css=get('android-contract-box.css').toString();
  assert.match(css,/\.acb-sprite\{[^}]*image-rendering:pixelated/);
  assert.match(css,/\.acb-art,.+object-fit:contain/);
  const js=get('android-contract-box.js').toString();
  assert.match(js,/AstralFourChrome\?\.mount/);
  assert.doesNotMatch(js,/独立契约库/);
  assert.doesNotMatch(js,/acb-detail-nav|acb-head/);
  for(const name of ['archive-egg','white-feather','filter']){
    const png=get('assets/contract-box-v1/'+name+'.png');
    assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);assert.ok(png.length<2048);
    if(name==='white-feather'){assert.equal(png.readUInt32BE(16),32);assert.equal(png.readUInt32BE(20),32);}
  }
});
test('confirmed contract slot layout retains accessible controls and distinct artwork',()=>{
 const css=get('android-contract-box.css').toString();
 assert.match(css,/grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
 assert.match(css,/\.acb-grid\.has-records\{grid-template-rows:repeat\(5,minmax\(44px,1fr\)\)/);
 for(const icon of ['paw','meeting']){
  const png=get('assets/contract-confirmed/'+icon+'.png');
  assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);assert.equal(png.readUInt32BE(16),96);assert.equal(png[25],6);
 }
});
