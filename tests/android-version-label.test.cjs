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
 const window={AstralVersionLabels:require('../android-version-labels.js')};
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
 assert.equal(find(main,'atm-build').textContent,'Ver. 0.18.0');
 assert.equal(about.hidden,true);
 const button=find(main,'atm-footer').children[0];
 button.onclick({currentTarget:button});
 assert.equal(about.hidden,false);
 assert.equal(find(about,'atm-detail-build').textContent,'0.18.0（Build 302）');
 assert.equal(menu.back(),true);
 assert.equal(about.hidden,true);
});
test('legacy and missing metadata are readable without concatenating a fake version',()=>{
 for(const [version,buildCode,label,detail] of [
  ['0.17.62',301,'Ver. 0.17.62','0.17.62（Build 301）'],
  ['0.18.0',303,'Ver. 0.18.0','0.18.0（Build 303）'],
  ['0.18.0',null,'Ver. 0.18.0','0.18.0'],
  [undefined,undefined,'—','—']
 ]){
  const {panel,find}=rendered(version,buildCode);
  assert.equal(find(panel,'atm-build').textContent,label);
  assert.equal(find(panel,'atm-detail-build').textContent,detail);
 }
});
test('six and seven digit structured build codes stay readable in version details',()=>{
 for(const [version,buildCode,detail] of [
  ['0.18.1',180100,'0.18.1（Build 180100）'],
  ['0.18.1',180101,'0.18.1（Build 180101）'],
  ['0.19.0',190000,'0.19.0（Build 190000）'],
  ['1.0.0',1000000,'1.0.0（Build 1000000）']
 ]){
  const {panel,find}=rendered(version,buildCode);
  assert.equal(find(panel,'atm-build').textContent,'Ver. '+version);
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

test('actual Gradle identity reaches the launch screen, settings and version panel',()=>{
 const gradle=src('android/app/build.gradle.kts');
 const version=gradle.match(/^val astralVersion = "([0-9.]+)"$/m)[1];
 const code=Number(gradle.match(/^val astralBuildCode = (\d+)$/m)[1]);
 const notes=JSON.parse(src('android/release-notes.json'));
 assert.equal(notes.version,version);
 assert.equal(notes.code,code);
 const html=src('android-landscape.html');
 const labels=html.indexOf('src="android-version-labels.js"');
 assert.ok(labels>=0);
 for(const script of ['android-title-menu.js','android-release-news.js','android-update.js']){
  assert.ok(labels<html.indexOf('src="'+script+'"'));
 }
 const call=html.match(/<script>(window\.AstralVersionLabels\.apply\([^<]+)<\/script>/)[1];
 assert.ok(html.indexOf('src="android-build-version.js"')>=0);
 assert.ok(html.indexOf('src="android-build-version.js"')<html.indexOf(call));
 const nodes=[{id:'launchVersion'},{id:''}];
 const window={AstralBuildVersion:version,AstralBuildCode:code};
 const env={window,document:{querySelectorAll(selector){assert.equal(selector,'[data-android-version]');return nodes}}};
 runInNewContext(src('android-version-labels.js'),env);
 runInNewContext(call,env);
 assert.equal(nodes[0].textContent,'Ver. '+version);
 assert.equal(nodes[1].textContent,'客户端版本 '+version);
 const {panel,find}=rendered(version,code);
 assert.equal(find(panel,'atm-build').textContent,nodes[0].textContent);
 assert.equal(find(panel,'atm-detail-build').textContent,version+'（Build '+code+'）');
 window.AstralBuildVersion=undefined;
 runInNewContext(call,env);
 assert.equal(nodes[0].textContent,'WEB PREVIEW');
 assert.equal(nodes[1].textContent,'ANDROID · WEB PREVIEW');
});
