// Run the vetted addon against the current APB engine, without replacing
// game code, republishing the role, or creating a production battle.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const [profilePath,addonPath]=process.argv.slice(2);
if(!profilePath||!addonPath)throw Error('Usage: node current-client-check.mjs candidate.json astral-mechanisms-addon.js');
const root=fileURLToPath(new URL('../../../',import.meta.url));
const ctx=vm.createContext({structuredClone,crypto:webcrypto,TextEncoder,TextDecoder});
for(const f of ['astral-portrait-elements.js','astral-portrait-synergy.js','astral-portrait-combat.js'])
 vm.runInContext(read(resolve(root,f),'utf8'),ctx,{filename:f,timeout:1000});
const original=ctx.AstralPortraitCombat;
const a={hp:7000,mp:100,attack:1100,defense:300,speed:120},b={hp:5800,mp:100,attack:650,defense:230,speed:95};
vm.runInContext(read(addonPath,'utf8'),ctx,{filename:'astral-mechanisms-addon.js',timeout:1000});
const core=ctx.AstralPortraitCombat, profile=JSON.parse(read(profilePath)).profile;
const compare=(a,b)=>assert.equal(JSON.stringify(a),JSON.stringify(b));
const x=original.create(a,b),y=core.create(a,b);
compare(x,y);compare(original.preview(x,8),core.preview(y,8));compare(original.step(x,0),core.step(y,0));
for(const level of [1,50,90]){
 for(const formation of ['standard','solo','duo','full']){
  const options=ctx.AstralReplay.scenario(level,[0,1,2,3],formation);
  const battle=ctx.AstralFormation.play({profile:ctx.AstralMechanisms.compile(profile),options});
  const commands=[];
  while(!battle.view().outcome){
   const choices=battle.choices(),order=[0,1,0,2,3];
   const choice=choices.find(c=>c.slot===order[commands.length%order.length])||choices[0];
   assert.ok(choice);assert.ok(commands.length<1000);
   if(formation==='solo')assert.ok(!choices.some(c=>c.slot===2));
   commands.push(choice);battle.act(choice);
  }
  const replay=ctx.AstralReplay.inspect({profile,commands:battle.request().commands,level,formation,talents:[0,1,2,3]});
  assert.equal(replay.canonical,ctx.AstralMechanisms.canonical(battle.view()));
 }
}
console.log('Current base APB unchanged; RC3 matches replay in 12 battles on the current client base.');
