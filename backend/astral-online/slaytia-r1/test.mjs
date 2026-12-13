import fs from 'node:fs'
import assert from 'node:assert/strict'
import {canonicalBytes} from '../official-resource-authority.mjs'
import {verifyAssets} from '../publisher.mjs'
import {project} from './projection.mjs'
import ref from './reference.mjs'
import apb from '../../../astral-portrait-combat.js'
const raw=fs.readFileSync('official-characters/CHR-900001/r1/package.json'),p=JSON.parse(raw)
assert(raw.equals(canonicalBytes(p)))
await verifyAssets(p,'.')
console.log('Canonical JSON, PNG x3, publisher APB 360 PASS')
for(let lv=1;lv<=90;lv++)for(let mask=0;mask<16;mask++){
 const t=[1,2,3,4].filter(i=>mask&(1<<(i-1)))
 const x=project(p,lv,t)
 assert.deepEqual(x.base,ref.stats(lv))
 for(let i=0;i<4;i++){
 const before=ref.start(lv,t)
 if(!i)before.mp-=150
 const expected=ref.cast(before,i)
 const st=apb.create(x.base,{hp:1000000,mp:100,attack:1,defense:100,speed:1},x.config,{ally:x.elemental,seed:1})
 st.ally.next=0;st.ally.mp=before.mp
 const result=apb.step(st,i)
 assert(Math.abs(result.ally.mp-expected.mp)<1e-7,[lv,mask,i,result.ally.mp,expected.mp].join('/'))
 assert.equal(result.log.at(-1).cost,expected.last.cost)
 assert.equal(result.ally.buffs[0]?.percent||0,expected.bonus)
 assert.equal(x.config.skills[i].effects[0].percent,expected.last.pct)
 assert(result.enemy.hp<1000000)
 }}
console.log('Offline APB projection 90 x 16 x 4 PASS')
import {createSlaytiaReader} from './state.mjs'
import {createHash} from 'node:crypto'
const s={level:1,breakthrough:0,unlocked:[],package_hash:createHash('sha256').update(raw).digest('hex')}
let rows=[s]
const read=createSlaytiaReader({authenticate:async t=>t==='ok'?{id:'fixture',role:'authenticated',email_confirmed_at:'yes',is_anonymous:false}:null,db:{async query(sql,args){assert.deepEqual(args,['fixture']);return {rows}}}})
await assert.rejects(read('invalid'))
assert.equal((await read('ok',[1])).config.skills[2].effects[1].percent,18)
for(rows of [[],[s,s],[{...s,package_hash:'invalid'}],[{...s,level:11}],[{...s,unlocked:[1,1]}],[{...s,unlocked:[5]}]])await assert.rejects(read('ok'))
rows=[{...s,unlocked:[1,2,3,4]}]
assert.deepEqual(await read('ok'),project(p,1,[1,2,3,4]))
console.log('Server adapter state fixtures PASS')
