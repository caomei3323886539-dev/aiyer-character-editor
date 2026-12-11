// Local-only credential utility. Never run generate in CI or a shared workspace.
import {createHash,createPublicKey} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,realpath,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {pinnedResourceKey} from './official-resource-authority.mjs';
export function authorityFingerprint(pem,resourceKey){
 const k=createPublicKey(pem);
 if(k.asymmetricKeyType!=='rsa'||k.asymmetricKeyDetails.modulusLength<3072||k.asymmetricKeyDetails.modulusLength>8192)throw Error('Use a dedicated RSA key of 3072–8192 bits');
 const der=k.export({type:'spki',format:'der'}),rk=resourceKey.export({type:'spki',format:'der'});
 if(der.equals(rk))throw Error('Authority key must differ from resource key');
 return createHash('sha256').update(der).digest('hex');
}
function openssl(args){const p=spawnSync('openssl',args,{stdio:'inherit'});if(p.error||p.status!==0)throw Error('OpenSSL did not complete; do not reuse partial output')}
async function main(){
 const [cmd,...rest]=process.argv.slice(2);
 if(cmd==='inspect'&&rest.length===1){
  const p=await readFile(resolve(rest[0]));if(p.length>16384||!p.toString('utf8').startsWith('-----BEGIN PUBLIC KEY-----'))throw Error('Provide public SPKI PEM only');
  console.log('AUTHORITY_PUBLIC_FINGERPRINT='+authorityFingerprint(p,await pinnedResourceKey()));return;
 }
 if(cmd!=='generate'||rest.length||!process.stdin.isTTY||!process.stdout.isTTY||process.env.CI)throw Error('Use generate in a trusted private interactive terminal, or inspect PUBLIC.pem');
 const home=await realpath(homedir());if(!home.startsWith('/')||/^\/(?:storage|sdcard|mnt\/media_rw|mnt\/sdcard)(?:\/|$)/.test(home))throw Error('Shared Android storage is not permitted');
 const dir=join(home,'.astral-authority');process.umask(0o077);
 await mkdir(dir,{mode:0o700}); // Must be new; never overwrite existing keys.
 const priv=join(dir,'authority-private-encrypted.pem'),pub=join(dir,'authority-public.pem');
 console.log('Create a strong unique passphrase when OpenSSL prompts. Never paste it into chat.');
 openssl(['genpkey','-algorithm','RSA','-pkeyopt','rsa_keygen_bits:3072','-aes-256-cbc','-out',priv]);
 openssl(['pkey','-in',priv,'-pubout','-out',pub]);
 if(((await stat(priv)).mode&0o077)!==0)throw Error('Private key permissions are unsafe');
 const pem=await readFile(pub);console.log('AUTHORITY_PUBLIC_FINGERPRINT='+authorityFingerprint(pem,await pinnedResourceKey()));
 console.log('PUBLIC_KEY_FILE='+pub);console.log('Encrypted private key remains in private HOME. Back it up securely. Do not upload it.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
