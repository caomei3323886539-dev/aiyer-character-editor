import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePackage,verifyAssets} from '../publisher.mjs';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {crc32,checkPng} from '../png-profile.mjs';
const sig=Buffer.from([137,80,78,71,13,10,26,10]);
function chunk(type,data){const h=Buffer.alloc(8),tail=Buffer.alloc(4);h.writeUInt32BE(data.length);h.write(type,4);tail.writeUInt32BE(crc32(Buffer.concat([h.subarray(4),data])));return Buffer.concat([h,data,tail])}
function makePng({w=64,h=64,filter=0,truncate=false,extra=Buffer.alloc(0),rasterLength}={}){const header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=6;const raw=Buffer.alloc(rasterLength??h*(w*4+1));raw[0]=filter;return Buffer.concat([sig,chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),...(truncate?[]:[chunk('IEND',Buffer.alloc(0))]),extra])}
const png=makePng();
const fresh=()=>({schemaVersion:1,characterId:'CHR-000001',revision:1,displayName:'测试占位',element:'空数',role:'输出',profile:{race:'天翼族',description:'仅供测试'},battleConfig:{engine:'APB-1.0-RC1-static-v1',base:{hp:1000,mp:100,attack:100,defense:100,speed:20},regen:0,skills:['普通攻击','主力技能','衍生技能','绝招'].map((slot,i)=>({slot,name:slot,cost:i*10,cooldown:i,minAction:1,effects:[{type:'damage',stat:'attack',percent:100+i*50,element:'innate'}]}))},assets:['portrait','battle-portrait','avatar'].map(kind=>({kind,path:'assets/character/official/CHR-000001/r1/'+kind+'.png',sha256:createHash('sha256').update(png).digest('hex'),bytes:png.length}))});
test('strict package rejects unreviewed fields and incompatible effects',()=>{assert.equal(validatePackage(fresh()).revision,1);for(const mutate of [x=>x.battleConfig.base.speed=1.5,x=>x.battleConfig.skills.pop(),x=>x.battleConfig.skills[0].cost=1,x=>x.battleConfig.skills[0].effects[0].type='summon',x=>x.assets[0].path='../a.png',x=>x.assets[1].sha256='bad',x=>x.profile.privateEmail='x',x=>x.battleConfig.synergy={},x=>x.battleConfig.skills[1].effects.push({...x.battleConfig.skills[1].effects[0]}),x=>x.displayName='<script>']){const x=fresh();mutate(x);assert.throws(()=>validatePackage(x))}});
test('file digest and APB execution probe',async()=>{const root=await mkdtemp(join(tmpdir(),'astral-publisher-'));try{const x=fresh();for(const a of x.assets){const path=join(root,a.path);await mkdir(dirname(path),{recursive:true});await writeFile(path,png)}assert.equal((await verifyAssets(x,root)).character_id,x.characterId);await writeFile(join(root,x.assets[0].path),Buffer.alloc(png.length));await assert.rejects(verifyAssets(x,root),/digest/)}finally{await rm(root,{recursive:true,force:true})}});
test('PNG profile rejects truncated, corrupt, malformed and oversized images with matching hashes',async()=>{
 const broken=Buffer.from(png);broken[broken.length-1]^=1;
 for(const v of [png.subarray(0,33),broken,makePng({truncate:true}),makePng({filter:5}),makePng({rasterLength:1}),makePng({extra:Buffer.from([0])}),makePng({w:65,h:64}),makePng({w:63,h:64})])assert.throws(()=>checkPng(v,'avatar'));
 const root=await mkdtemp(join(tmpdir(),'astral-invalid-'));
 try{const x=fresh();for(const a of x.assets){const path=join(root,a.path);await mkdir(dirname(path),{recursive:true});await writeFile(path,png)}
 const invalid=makePng({filter:5});const a=x.assets[0];a.sha256=createHash('sha256').update(invalid).digest('hex');a.bytes=invalid.length;await writeFile(join(root,a.path),invalid);await assert.rejects(verifyAssets(x,root),/PNG.*row filter/);
 }finally{await rm(root,{recursive:true,force:true})}
});
