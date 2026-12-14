import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import vm from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'
const scope=vm.createContext({})
scope.window=scope
for (const name of ['astral-portrait-elements','astral-portrait-synergy','astral-portrait-combat','astral-mechanisms-addon','soul-profile']) vm.runInContext(read(name+'.js','utf8'),scope)
const p=scope.AstralMechanisms.compile(scope.AstralSoulR1)
const c=JSON.parse(read('official-characters/CHR-900002/r1/battle.json'))
test('pinned CHR-900002 R1 and separate art',()=>{
 assert.equal(c.status,'unsigned')
 assert.equal(p.id,c.characterId)
 assert.equal(p.revision,c.revision)
 for(const [k,v] of Object.entries(c.battle))if(k!=='exploration')assert.deepEqual(JSON.parse(JSON.stringify(scope.AstralSoulR1[k])),v)
 for(const asset of c.assets)assert.equal(createHash('sha256').update(read(asset.path)).digest('hex'),asset.sha256)
 assert.equal(c.assets.find(a=>a.kind==='battle-portrait').sha256,scope.AstralSoulArt.hash)
})
for(const level of [1,50,90])for(const mode of ['solo','duo'])test(mode+' '+level,()=>{
 for(let mask=0;mask<16;mask++){
 const options=scope.AstralReplay.scenario(level,[0,1,2,3].filter(i=>mask>>i&1),mode)
 const s={profile:p,battleId:'trial',options},g=scope.AstralFormation.play(s)
 assert.equal(g.choices().some(x=>x.slot===2),mode==='duo')
 assert.throws(()=>g.act({slot:0,target:0}))
 while(!g.view().outcome)g.act(g.choices()[0])
 assert.equal(scope.AstralReplay.adjudicate(s,g.request()).outcome,g.view().outcome)
 assert.throws(()=>scope.AstralReplay.adjudicate(s,{...g.request(),reward:1}))
 }
})
