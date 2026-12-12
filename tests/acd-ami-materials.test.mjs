import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const M=require('../astral-materials.js');
const doc=JSON.parse(readFileSync(new URL('../assets/materials/materials.json',import.meta.url),'utf8'));
test('AMI exact catalog and all thirteen PNG byte/hash/header checks',()=>{
 const rows=M.validate(doc);assert.equal(rows.length,13);
 for(const m of rows){const b=readFileSync(new URL('../'+m.icon,import.meta.url));assert.equal(b.length,m.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),m.sha256);assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(b.toString('ascii',12,16),'IHDR');assert.equal(b.readUInt32BE(16),512);assert.equal(b.readUInt32BE(20),512);assert.equal(b[25],6);}
 assert.deepEqual(rows.filter(x=>x.xp).map(x=>x.xp),[8000,12000,25000,2000,7500,20000]);
 assert.deepEqual(rows.filter(x=>x.kind==='reserved-cap').map(x=>x.id),['009','010']);
});
test('AMI rejects path traversal, duplicate id, altered XP and partial catalog',()=>{for(const edit of [d=>d.materials[0].image='../foo.png',d=>d.materials[1].id='001',d=>d.materials[0].effect='1角色经验值',d=>d.materials.pop()]){const d=structuredClone(doc);edit(d);assert.throws(()=>M.validate(d));}});
test('AMI public catalog never fabricates inventory or modifies source',async()=>{const rows=await M.load(async()=>({ok:true,json:async()=>structuredClone(doc)}));const items=M.catalogItems(rows);assert.equal(items.length,13);assert.ok(items.every(x=>x.catalogOnly&&x.qty===''&&x.image==='assets/materials/icons/'+x.materialId+'.png'));assert.ok(items[0].note.includes(doc.materials[0].description));await assert.rejects(M.load(async()=>({ok:false})));});
