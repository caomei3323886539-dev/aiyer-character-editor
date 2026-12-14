import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const get = path => readFileSync(new URL('../' + path, import.meta.url));
const source = get('android-data-management.js').toString();
class Element {
  constructor(tag) {this.tag=tag;this.children=[];this.attrs={};this.listeners={};this.classList={add:(v)=>this.className=v};}
  append(...children) {this.children.push(...children);}
  replaceChildren(...children) {this.children=children;}
  setAttribute(key,value) {this.attrs[key]=value;}
  addEventListener(key,value) {this.listeners[key]=value;}
  querySelector(tag) {return walk(this).find(e=>e.tag===tag);}
  click() {if(!this.disabled)this.listeners.click();}
  focus() {}
}
const walk = node => [node,...node.children.flatMap(walk)];
const cls = (node, name) => walk(node).filter(e=>e.className?.split(' ').includes(name));
const allText = root => walk(root).map(e=>e.textContent||'').join(' ');
function render(input) {
  let left=0, reads=0;
  const window={};
  runInNewContext(source,{window,document:{createElement:tag=>new Element(tag)}});
  const root=new Element('div');
  window.AstralDataManagement.mount(root,{read:()=>{reads++;return input()},leave:()=>{left++;}});
  return {root,counts:()=>[reads,left]};
}

test('approved data-management screen is Android-only, mounts from the real workspace and uses raster assets',()=>{
  const html=get('android-landscape.html').toString(), workspace=get('android-workspace.js').toString();
  assert.ok(html.indexOf('android-data-management.js') < html.indexOf('android-workspace.js'));
  assert.match(html,/href="android-data-management.css"/);
  assert.match(workspace,/section==='数据管理'\)\{\$\('nav'\).hidden=true;window.AstralDataManagement.mount\(root,\{read:\(\)=>window.AstralArchiveStore.read\(\),leave:\(\)=>returnLobby\(\),home:goLobbyHome\}\);return/);
  assert.doesNotMatch(get('index.html').toString(),/android-data-management/);
  for(const name of ['archive-core','general','companion'])assert.deepEqual([...get('assets/data-management-v1/'+name+'.png').subarray(0,8)],[137,80,78,71,13,10,26,10]);
});
test('read-only archive navigation preserves real profile names, filters and page count without mutating the store',()=>{
  const records=[
    {id:'one',name:'斯蕾缇娅'},
    {id:'two',name:'旧名称',characterType:'companion',companionProfile472:{name:'U'}},
    {id:'three',name:'缘'},
    {id:'four',name:'测试'}].map(record=>Object.freeze(record));
  const archive=Object.freeze({list:Object.freeze(records),active:'four'});
  const {root,counts}=render(()=>archive);
  const buttons = () => cls(root,'adm-row');
  assert.equal(buttons().length,1);
  assert.match(allText(cls(root,'adm-details')[0]),/测试.*four/);
  walk(root).find(e=>e.attrs['aria-label']==='上一页').click();
  assert.equal(buttons().length,3);
  buttons()[1].click();
  assert.match(allText(cls(root,'adm-details')[0]),/U.*伴生器档案.*two/);
  assert.doesNotMatch(allText(root),/旧名称/);
  cls(root,'adm-tabs')[0].children[2].click();
  assert.equal(buttons().length,1);
  assert.match(allText(cls(root,'adm-count')[0]),/01.*份档案/);
  cls(root,'adm-tabs')[0].children[1].click();
  assert.equal(buttons().length,3);
  assert.deepEqual(counts(),[1,0]);
  assert.equal(archive.active,'four');
  cls(root,'adm-back')[0].click();
  assert.deepEqual(counts(),[1,1]);
});
test('empty, unmatched and invalid archives are distinct recoverable states',()=>{
  const {root}=render(()=>({list:[],active:''}));
  assert.match(allText(root),/还没有已保存的档案/);
  cls(root,'adm-tabs')[0].children[2].click();
  assert.match(allText(root),/此分类暂无档案/);
  assert.equal(cls(root,'adm-page')[0].textContent,'');
  const corrupt=render(()=>{throw Error('damaged');});
  assert.match(allText(corrupt.root),/无法读取本地档案/);
  assert.match(allText(corrupt.root),/本地存档未被修改/);
  assert.equal(cls(corrupt.root,'adm-row').length,0);
});
