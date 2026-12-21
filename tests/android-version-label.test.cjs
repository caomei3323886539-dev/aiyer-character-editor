const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {test}=require('node:test');
const assert=require('node:assert/strict');

const src=path=>readFileSync(join(__dirname,'..',path),'utf8');
const mountSource=src('android-title-menu.js');
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};}
 append(...nodes){this.children.push(...nodes);}
 setAttribute(){}
 focus(){this.focused=true;}
 close(){}
}
function rendered(version,buildCode){
 const window={};
 runInNewContext(mountSource,{window,document:{createElement:tag=>new Element(tag)}});
 const panel=new Element('dialog');
 const menu=window.AstralTitleMenu.mount(panel,{version,buildCode,details:new Element('div'),run(){}});
 const find=(root,cl)=>root.className===cl?root:root.children.map(el=>find(el,cl)).find(Boolean);
 return {panel,menu,find};
}
test('title menu shows only the release version and details show the actual build number',()=>{
 const {panel,menu,find}=rendered('0.18.0',302);
 const main=find(panel,'atm-content');
 const about=find(panel,'atm-content atm-about');
 assert.equal(find(main,'atm-build').textContent,'客户端 v0.18.0');
 assert.equal(about.hidden,true);
 const button=find(main,'atm-footer').children[0];
 button.onclick({currentTarget:button});
 assert.equal(about.hidden,false);
 assert.equal(find(about,'atm-detail-build').textContent,'客户端 v0.18.0 · 构建 302');
 assert.equal(menu.back(),true);
 assert.equal(about.hidden,true);
});
test('legacy and missing metadata are readable without concatenating a fake version',()=>{
 for(const [version,buildCode,label,detail] of [
  ['0.17.62',301,'客户端 v0.17.62','客户端 v0.17.62 · 构建 301'],
  ['0.18.0',303,'客户端 v0.18.0','客户端 v0.18.0 · 构建 303'],
  ['0.18.0',null,'客户端 v0.18.0','客户端 v0.18.0'],
  [undefined,undefined,'客户端 —','客户端 —']
 ]){
  const {panel,find}=rendered(version,buildCode);
  assert.equal(find(panel,'atm-build').textContent,label);
  assert.equal(find(panel,'atm-detail-build').textContent,detail);
 }
});
test('six and seven digit structured build codes stay readable in version details',()=>{
 for(const [version,buildCode,detail] of [
  ['0.18.1',180100,'客户端 v0.18.1 · 构建 180100'],
  ['0.18.1',180101,'客户端 v0.18.1 · 构建 180101'],
  ['0.19.0',190000,'客户端 v0.19.0 · 构建 190000'],
  ['1.0.0',1000000,'客户端 v1.0.0 · 构建 1000000']
 ]){
  const {panel,find}=rendered(version,buildCode);
  assert.equal(find(panel,'atm-build').textContent,'客户端 v'+version);
  assert.equal(find(panel,'atm-detail-build').textContent,detail);
 }
});
test('the updater passes display and build metadata separately',()=>{
 const update=src('android-update.js');
 assert.match(update,/version:\s*window\.AstralBuildVersion,\s*buildCode:\s*window\.AstralBuildCode,/);
 const gradle=src('android/app/build.gradle.kts');
 assert.match(gradle,/^val astralVersion = "\d+\.\d+\.\d+"$/m);
 assert.match(gradle,/^val astralBuildCode = [1-9]\d*$/m);
 assert.match(gradle,/versionCode = astralBuildCode; versionName = astralVersion/);
});
