import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {makeStagingCandidateMaterializer} from './studio-private-objects.mjs';

const id='00000000-0000-4000-8000-000000000001';
const origin='https://ertlbibrsblzyhlijmir.supabase.co';
const files=['candidate.json','manifest.json','manifest.sig','roles/CHR-900002/package.json',
 'roles/CHR-900002/envelope.json','roles/CHR-900002/owner.sig'].map(path=>({
 path,bytes:4,sha256:createHash('sha256').update('data').digest('hex'),
 signedUrl:origin+'/storage/v1/object/sign/acd-v2-private-review/'+id+'/'+path+'?token=fixture-storage-read-token',
}));
const options=(list=files,fetcher=async()=>new Response('data'))=>({approvedObjects:new Map([[id,list]]),fetcher});

test('known request streams immutable temporary files and cleanup removes the directory',async()=>{
 let count=0;
 const load=makeStagingCandidateMaterializer(options(files,async(url,req)=>{
  count++;assert.equal(req.redirect,'error');assert.equal(req.method,'GET');
  assert.equal(req.credentials,'omit');assert.ok(files.some(f=>f.signedUrl===url));
  return new Response(new ReadableStream({start(c){
   c.enqueue(Buffer.from('da'));c.enqueue(Buffer.from('ta'));c.close();
  }}),{headers:{'content-length':'4'}});
 }));
 assert.equal(await load('not-approved'),null);assert.equal(count,0);
 const out=await load(id);
 try{
  assert.equal(out.descriptorSha256,files[0].sha256);assert.equal(count,files.length);
  assert.equal(await readFile(join(out.root,id,'candidate.json'),'utf8'),'data');
 }finally{await out.cleanup()}
 await assert.rejects(stat(out.root),{code:'ENOENT'});
});

test('rejects off-project, different object, unsafe paths, and overbudget metadata before any request',()=>{
 for(const change of [
  f=>f.signedUrl=f.signedUrl.replace(origin,'https://example.org'),
  f=>f.signedUrl=f.signedUrl.replace(id,'00000000-0000-4000-8000-000000000009'),
  f=>f.signedUrl+='&download=secret',
  f=>f.path='resources/assets/../outside',
  f=>f.bytes=200_001,
  f=>f.sha256='not-a-hash',
 ]){
  const list=structuredClone(files);change(list[0]);
  assert.throws(()=>makeStagingCandidateMaterializer(options(list)),/STAGED_OBJECT_CONFIG_REQUIRED/);
 }
});

test('private downloads fail closed without exposing signed links',async()=>{
 for(const respond of [
  ()=>new Response('evil'),()=>new Response('oversize'),()=>new Response('e'),
  ()=>new Response('',{status:403}),()=>Response.redirect('https://example.org'),
  ()=>{throw Error('fixture-storage-read-token')},
 ]){
  const load=makeStagingCandidateMaterializer(options(files,respond));
  await assert.rejects(load(id),{message:'STUDIO_STORAGE_UNAVAILABLE'});
 }
});
