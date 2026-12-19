// Optional staging-only materialization for the read-only review handler.
// The operator supplies short-lived signed GET URLs, never request JSON.
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,open,rm} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';

const origin='https://ertlbibrsblzyhlijmir.supabase.co';
const prefix='/storage/v1/object/sign/acd-v2-private-review/';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const sha=/^[a-f0-9]{64}$/;
const token=/^[A-Za-z0-9._~-]{20,8192}$/;
const fail=code=>{throw Error(code)};
const smallFiles=new Map([['candidate.json',200_000],['manifest.json',2_000_000],['manifest.sig',1024]]);
function pathLimit(path){
 if(typeof path!=='string'||path.length>512||/[\\%?#:\u0000-\u001f\u007f]/.test(path)||
  path.split('/').some(s=>!s||s==='.'||s==='..'))return 0;
 if(smallFiles.has(path))return smallFiles.get(path);
 const role=/^roles\/CHR-(?!000000)[0-9]{6}\/(package\.json|envelope\.json|owner\.sig)$/.exec(path);
 if(role)return {'package.json':4_000_000,'envelope.json':32_000,'owner.sig':1024}[role[1]];
 return path.startsWith('resources/assets/')?20_000_000:0;
}
function approvedUrl(raw,id,path){
 try{
  const url=new URL(raw);
  if(url.origin!==origin||url.username||url.password||url.hash||
     url.pathname!==prefix+id+'/'+path.split('/').map(encodeURIComponent).join('/')||
     Array.from(url.searchParams.keys()).join(',')!=='token'||!token.test(url.searchParams.get('token')??''))return null;
  return url.href;
 }catch{return null}
}
async function download({file,at,fetcher,signal}){
 const r=await fetcher(file.url,{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',signal});
 if(r.status!==200||!r.body||r.redirected)fail('STAGED_OBJECT_DOWNLOAD');
 const len=r.headers.get('content-length');
 if(len!==null&&len!==String(file.bytes)){await r.body.cancel();fail('STAGED_OBJECT_SIZE')}
 const hash=createHash('sha256');
 const fd=await open(at,'wx',0o600);
 const reader=r.body.getReader();
 let written=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   if(value.byteLength+written>file.bytes)fail('STAGED_OBJECT_SIZE');
   hash.update(value);
   let offset=0;
   while(offset<value.byteLength){
    const {bytesWritten}=await fd.write(value,offset,value.byteLength-offset,written);
    if(bytesWritten<1)fail('STAGED_OBJECT_WRITE');
    written+=bytesWritten;offset+=bytesWritten;
   }
  }
  if(written!==file.bytes||hash.digest('hex')!==file.sha256)fail('STAGED_OBJECT_INTEGRITY');
 }finally{
  try{await reader.cancel()}catch{}
  reader.releaseLock();
  await fd.close();
 }
}
export function makeStagingCandidateMaterializer({approvedObjects,fetcher=fetch}){
 if(!(approvedObjects instanceof Map)||typeof fetcher!=='function'||approvedObjects.size>50)
  fail('STAGED_OBJECT_CONFIG_REQUIRED');
 const pins=new Map();
 for(const [id,files] of approvedObjects){
  if(typeof id!=='string'||!uuid.test(id)||!Array.isArray(files)||files.length<6||files.length>603)
   fail('STAGED_OBJECT_CONFIG_REQUIRED');
  const objects=new Map();let total=0;
  for(const f of files){
   const max=pathLimit(f?.path);
   if(!max||objects.has(f.path)||!Number.isSafeInteger(f.bytes)||f.bytes<1||f.bytes>max||
    typeof f.sha256!=='string'||!sha.test(f.sha256)||typeof f.signedUrl!=='string')fail('STAGED_OBJECT_CONFIG_REQUIRED');
   const url=approvedUrl(f.signedUrl,id,f.path);
   total+=f.bytes;
   if(!url||total>64_000_000)fail('STAGED_OBJECT_CONFIG_REQUIRED');
   objects.set(f.path,{url,path:f.path,bytes:f.bytes,sha256:f.sha256});
  }
  if([...smallFiles.keys()].some(f=>!objects.has(f)))fail('STAGED_OBJECT_CONFIG_REQUIRED');
  pins.set(id,objects);
 }
 return async requestId=>{
  const files=pins.get(requestId);
  if(!files)return null;
  const root=await mkdtemp(join(tmpdir(),'acd-private-review-'));
  const cleanup=()=>rm(root,{recursive:true,force:true});
  const totalTime=AbortSignal.timeout(90_000);
  try{
   for(const file of files.values()){
    const at=join(root,requestId,file.path);
    await mkdir(dirname(at),{recursive:true,mode:0o700});
    const signal=AbortSignal.any([totalTime,AbortSignal.timeout(15_000)]);
    await download({file,at,fetcher,signal});
   }
   return {root,descriptorSha256:files.get('candidate.json').sha256,cleanup};
  }catch{
   await cleanup();
   // No signed link, token, storage response, or filesystem path in the error.
   fail('STUDIO_STORAGE_UNAVAILABLE');
  }
 };
}
