import catalog from '../../../astral-official-catalog.js'
import {readFileSync as read} from 'node:fs'
import assert from 'node:assert/strict'
import {validatePackage} from '../publisher.mjs'
const row=validatePackage(JSON.parse(read('official-characters/CHR-900001/r1/package.json')))
const [c]=catalog.readRows([row])
assert.equal(c.id,'CHR-900001')
assert.equal(c.skills[3].name,'神羽天击')
assert.equal(catalog.ownership({state:'ready',rows:[]}).levels.has(c.id),false)
assert.equal(catalog.ownership({state:'ready',rows:[{character_id:c.id,level:1}]}).levels.get(c.id),1)
const f={fetcher:async path=>new Response(read(path))}
assert.equal((await catalog.verifiedPortrait(c.assets.portrait,f)).size,c.assets.portrait.bytes)
await assert.rejects(catalog.verifiedPortrait({...c.assets.portrait,sha256:'0'.repeat(64)},f))
console.log('Catalog, ownership and portrait validation PASS')
