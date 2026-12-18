import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {catalogForBattleProtocol,R2_PROTOCOL} from '../backend/astral-online/slaytia-release-compat.mjs';
import catalog from '../astral-official-catalog.js';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const page=read('astral-official-catalog-page.js');
const account=read('astral-account-client.js');
const scripts=new vm.Script(account+'\n'+page);
const modern={
 schema_version:1,character_id:'CHR-900001',revision:2,display_name:'斯蕾缇娅',element:'空数',role:'输出',
 profile:{race:'天翼族',rarity:5},battle_config:{skills:catalog.slaytiaR2Skills.map(x=>({name:x.name}))},
 asset_manifest:Object.entries(catalog.slaytiaR2Art).map(([kind,sha256])=>({kind,sha256,bytes:100,path:'assets/character/official/CHR-900001/r2/'+kind+'.png'}))
};
async function launch({build,host,origin='https://appassets.androidplatform.net',parentOrigin=origin}={}){
 const location=new URL('/astral-official-catalog.html',origin);
 const parent={location:new URL(parentOrigin),AstralBuildCode:build};
 if(host)parent.AstralCatalogHost={};
 const paths=[], node={};
 const ctx={ location,document:{getElementById:()=>node},AbortSignal,structuredClone,
  fetch:async url=>{paths.push(new URL(url).pathname);return Response.json({schema:1,
   characters:catalogForBattleProtocol([modern],new URL(url).pathname.includes('/v2/')?R2_PROTOCOL:null)});},
  parent, addEventListener(){},AstralSystemUI:{title(){}},
  AstralOfficialCatalog:{mount(_root,opts){ctx.result=opts.load();return {}}}
 };
 ctx.window=ctx;parent.addEventListener=()=>{};
 scripts.runInNewContext(ctx);
 return {paths, rows:catalog.readRows(await ctx.result)};
}
test('real catalog page inherits installed Android version from the same-origin lobby',async()=>{
 for(const build of [294,295,296,297]){
  const {paths,rows}=await launch({build,host:true});
  const revision=build>=296?2:1;
  assert.deepEqual(paths,['/functions/v1/astral-account/v'+revision+'/world-catalog']);
  assert.equal(rows[0].revision,revision);
  assert.equal(catalog.validateSlaytiaRelease(rows[0]),true);
 }
 assert.match(catalog.slaytiaR2Skills[0].effect,/120%.*空域裂痕/);
 assert.match(catalog.slaytiaR2Skills[1].effect,/各 75%/);
 assert.match(catalog.slaytiaR2Skills[2].effect,/空域共鸣/);
 assert.match(catalog.slaytiaR2Skills[3].effect,/清除裂痕.*1321%/);
});
test('the catalog cannot inherit an Android release protocol from an untrusted or web host',async()=>{
 for(const options of [{build:297,host:false},{build:297,host:true,parentOrigin:'https://qa.invalid'},
    {build:297,host:true,origin:'https://qa.invalid'}]){
  const {paths}=await launch(options);
  assert.deepEqual(paths,['/functions/v1/astral-account/v1/world-catalog']);
 }
});
