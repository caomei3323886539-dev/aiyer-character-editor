// Alpha 3C.2B — server-only adapters; no public endpoint or production credential.
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,realpath,stat,mkdir,writeFile,rm} from 'node:fs/promises';
import {join,resolve,dirname,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {readApprovedResourcePackage} from './official-resource-authority.mjs';
import {createTrustedPublisher} from './trusted-publisher.mjs';
const exec=promisify(execFile),hash=x=>createHash('sha256').update(x).digest('hex');
const project='https://pzpqkcaqqkkglvbatosc.supabase.co';
const resourceBase='https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/main/resource-updates';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,id=/^[A-Za-z0-9_-]{8,100}$/;
const fail=p=>{throw Error('Publisher runtime: '+p)};
async function boundedResponse(res,max){if(!res.ok||!res.body)fail('upstream unavailable');const parts=[];let size=0;const reader=res.body.getReader();try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();fail('upstream size limit')}parts.push(Buffer.from(value))}}finally{reader.releaseLock()}return Buffer.concat(parts)}
export function makeAuth(config){
 const {publicKey,fetcher=fetch,requireMfa=false}=config;
 return makeProjectAuth({publicKey,fetcher,requireMfa,origin:project,ownerOnly:false});
}
const acceptanceProject='https://ertlbibrsblzyhlijmir.supabase.co';
export function makeAcceptanceOwnerAuth({publicKey,fetcher=fetch}){
 return makeProjectAuth({publicKey,fetcher,requireMfa:true,origin:acceptanceProject,ownerOnly:true});
}
function makeProjectAuth({publicKey,fetcher,requireMfa,origin,ownerOnly}){
 if(typeof publicKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publicKey))fail('publishable key required');
 return async token=>{
  if(typeof token!=='string'||!/^[A-Za-z0-9._~-]{20,8192}$/.test(token))fail('invalid token');
  const call=async(path,body)=>JSON.parse((await boundedResponse(await fetcher(origin+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(10000),headers:{apikey:publicKey,Authorization:'Bearer '+token,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:'{}'}:{})}),65536)).toString('utf8'));
  const u=await call('/auth/v1/user',false);if(!u||!uuid.test(u.id)||u.role!=='authenticated'||u.is_anonymous!==false||!Number.isFinite(Date.parse(u.email_confirmed_at)))fail('verified identity required');
  let sessionId;
  if(requireMfa){
   // Only inspect claims after the exact token was accepted by trusted Auth.
   let claims;try{const parts=token.split('.');if(parts.length!==3)throw Error();claims=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'))}catch{fail('MFA token required')}
   if(claims.sub!==u.id||claims.aal!=='aal2'||!uuid.test(claims.session_id)||!Number.isFinite(claims.exp)||claims.exp<=Date.now()/1000||!Array.isArray(u.factors)||!u.factors.some(f=>f.factor_type==='totp'&&f.status==='verified'))fail('verified TOTP MFA required');
   sessionId=claims.session_id;
  }
  const a=await call('/rest/v1/rpc/astral_account',true);if(!a||a.user_id!==u.id||a.status!=='active'||!['admin','owner'].includes(a.authority))fail('active administrator required');
  if(ownerOnly&&a.authority!=='owner')fail('active Owner required');
  if(requireMfa){const o=await call('/rest/v1/rpc/astral_operator_status',true);if(o?.schemaVersion!==1||o.authority!==a.authority||o.sessionActive!==true||o.mfaSession!==true||o.totpBound!==true)fail('live operator MFA session required');}
  return {id:u.id,role:u.role,is_anonymous:false,email_confirmed_at:u.email_confirmed_at,...(ownerOnly?{sessionId,authority:'owner'}:{})};
 };
}
// Base64 JSON is sent via stdin, never interpolated as arbitrary SQL or shell arguments.
// Fixed query templates; psql connects with only the specified environment.
export function makeDatabase({host,port=5432,database='postgres',user,password,rootCert,localTest=false}){
 if(typeof host!=='string'||!host||!Number.isInteger(port)||port<1||port>65535||!/^astral_publisher_login(?:\.[a-z0-9]+)?$/.test(user)||!password||typeof database!=='string'||!database)fail('restricted DB configuration required');
 if(localTest){if(!['localhost','127.0.0.1'].includes(host)||database!=='astral_test'||user!=='astral_publisher_login')fail('isolated test DB only')}
 else {
  const direct=host==='db.pzpqkcaqqkkglvbatosc.supabase.co'&&user==='astral_publisher_login';
  const sessionPooler=/^aws-[0-9]+-ap-southeast-1\.pooler\.supabase\.com$/.test(host)&&user==='astral_publisher_login.pzpqkcaqqkkglvbatosc';
  if((!direct&&!sessionPooler)||port!==5432||database!=='postgres'||typeof rootCert!=='string'||!rootCert)fail('production direct or project session-pooler TLS configuration required');
 }
 const env={PATH:process.env.PATH,PGHOST:host,PGPORT:String(port),PGDATABASE:database,PGUSER:user,PGPASSWORD:password,PGSSLMODE:localTest?'disable':'verify-full',...(localTest?{}:{PGSSLROOTCERT:rootCert}),PGCONNECT_TIMEOUT:'10',PGCLIENTENCODING:'UTF8'};
 async function query(input,body){
  const encoded=Buffer.from(JSON.stringify(input)).toString('base64');if(encoded.length>8_000_000)fail('DB input too large');
  const sql="begin; set local role astral_publisher_worker; set local statement_timeout='20s'; set local lock_timeout='8s'; with x as (select pg_catalog.convert_from(pg_catalog.decode('"+encoded+"','base64'),'UTF8')::jsonb as j) "+body+"; commit;\n";
  return new Promise((ok,bad)=>{const child=spawn('psql',['-X','-qAt','-w','-v','ON_ERROR_STOP=1'],{env,stdio:['pipe','pipe','pipe']});const chunks=[];let size=0,failed=false;const timer=setTimeout(()=>{failed=true;child.kill();bad(Error('DB outcome uncertain; reconcile approval before retry'))},35000);child.stdout.on('data',v=>{size+=v.length;if(size>8_000_000){failed=true;child.kill();bad(Error('DB result too large'))}else chunks.push(Buffer.from(v))});child.stderr.resume();child.stdin.on('error',()=>{});child.on('error',()=>{clearTimeout(timer);bad(Error('DB connection failed'))});child.on('close',code=>{clearTimeout(timer);if(failed)return;if(code!==0)return bad(Error('DB transaction rejected or outcome uncertain'));try{const data=Buffer.concat(chunks).toString('utf8');ok(data.trim()?JSON.parse(data):null)}catch{bad(Error('DB receipt invalid; reconcile approval before retry'))}});child.stdin.end(sql)});
 }
 return {
  getApproval:async approvalId=>{if(!id.test(approvalId))fail('approval id');return query({approvalId},"select jsonb_build_object('approvalId',a.approval_id,'actor',a.actor,'characterId',a.character_id,'expectedRevision',a.expected_revision,'sourceCommit',a.source_commit,'ciRunId',a.ci_run_id,'clientVersionCode',a.client_version_code,'resourceVersion',a.resource_version,'manifestSha256',a.manifest_sha256,'envelopeSha256',a.envelope_sha256,'packageSha256',a.package_sha256,'expiresAt',a.expires_at,'revoked',a.revoked) from astral_release_private.approvals a,x where a.approval_id=x.j->>'approvalId'")},
  issue:async input=>query(input,"select astral_release_private.issue((j->>'actor')::uuid,j->>'approvalId',j->'payload',j->>'envelopeSha256',j->>'packageSha256',j->>'sourceCommit',(j->>'ciRunId')::bigint,(j->>'clientVersionCode')::bigint,(j->>'resourceVersion')::bigint,j->>'manifestSha256') from x")
 };
}
async function staged(root,path,max){const full=await realpath(join(root,path));if(!full.startsWith(root+sep))fail('staging escape');const st=await stat(full);if(!st.isFile()||st.size<1||st.size>max)fail('staged file invalid');return readFile(full)}
export function makeArtifactLoader({gitDir,approvalRoot,fetcher=fetch}){
 return async a=>{
  if(!id.test(a.approvalId)||!/^CHR-[0-9]{6}$/.test(a.characterId)||!Number.isInteger(a.expectedRevision)||a.expectedRevision<0||a.expectedRevision>=2147483647||!/^[a-f0-9]{40}$/.test(a.sourceCommit)||!Number.isSafeInteger(a.clientVersionCode)||a.clientVersionCode<131||!Number.isSafeInteger(a.resourceVersion)||a.resourceVersion<1)fail('artifact context');
  const repo=await realpath(gitDir),stage=await realpath(approvalRoot);
  const git=async(args,max)=>{try{return (await exec('git',['--git-dir='+repo,...args],{encoding:'buffer',maxBuffer:max,timeout:15000,env:{PATH:process.env.PATH,GIT_NO_REPLACE_OBJECTS:'1',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0'}})).stdout}catch{fail('immutable Git object unavailable')}};
  if((await git(['cat-file','-t',a.sourceCommit],64)).toString().trim()!=='commit')fail('source is not a commit');
  const readBlob=async(path,max)=>{const tree=(await git(['ls-tree',a.sourceCommit,'--',path],4096)).toString().trim();if(!/^100644 blob [a-f0-9]{40}\t/.test(tree)||tree.split('\t')[1]!==path)fail('nonregular source blob');return git(['cat-file','blob',a.sourceCommit+':'+path],max)};
  const packageBytes=await readBlob('official-characters/'+a.characterId+'/r'+(a.expectedRevision+1)+'/package.json',4_000_000);
  if(hash(packageBytes)!==a.packageSha256)fail('approved package digest');
  const pkg=readApprovedResourcePackage(packageBytes);
  if(pkg.characterId!==a.characterId||pkg.revision!==a.expectedRevision+1)fail('approved character revision');
  const root=await mkdtemp(join(tmpdir(),'astral-publish-'));
  try{
   const base=resourceBase+'/'+a.clientVersionCode;
   const fetchBytes=async(path,max)=>boundedResponse(await fetcher(base+'/'+path,{redirect:'error',signal:AbortSignal.timeout(20000),cache:'no-store'}),max);
   const resourceManifestBytes=await fetchBytes('manifest.json',2_000_000),resourceSignature=await fetchBytes('manifest.sig',1024);
   if(hash(resourceManifestBytes)!==a.manifestSha256)fail('active resource manifest mismatch');
   const m=JSON.parse(resourceManifestBytes.toString('utf8'));if(m.resourceVersion!==a.resourceVersion||m.clientVersionCode!==a.clientVersionCode)fail('active resource version mismatch');
   for(const p of pkg.assets){const src=await readBlob(p.path,20*1024*1024),live=await fetchBytes(a.resourceVersion+'/'+p.path,20*1024*1024);if(src.length!==p.bytes||hash(src)!==p.sha256||!src.equals(live))fail('source and deployed PNG mismatch');const dest=join(root,p.path);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,src,{flag:'wx',mode:0o600})}
   const envelopeBytes=await staged(stage,a.approvalId+'/envelope.json',16384),authoritySignature=await staged(stage,a.approvalId+'/envelope.sig',1024);
   return {packageBytes,resourceManifestBytes,resourceSignature,envelopeBytes,authoritySignature,repoRoot:root,cleanup:()=>rm(root,{recursive:true,force:true})};
  }catch(e){await rm(root,{recursive:true,force:true});throw e}
 };
}
export function makeRuntime(config){const db=makeDatabase(config.db);return createTrustedPublisher({...db,authenticate:makeAuth({...config.auth,requireMfa:true}),loadArtifact:makeArtifactLoader(config.artifacts),resourcePublicKey:config.resourcePublicKey,authorityPublicKey:config.authorityPublicKey,branch:config.branch,workflowSha256:config.workflowSha256,githubToken:config.githubToken,fetcher:config.githubFetcher})}
