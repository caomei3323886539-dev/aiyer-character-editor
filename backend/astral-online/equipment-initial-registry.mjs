// Initial production registry only. No equipment, approval, database write or private-key output.
import {createPrivateKey,createPublicKey,createHash,sign,verify,constants} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {prepareRegistry} from './equipment-registry-deployment.mjs';
const out=process.argv[2];if(!out||process.argv.length!==3)throw Error('Output directory required');
const pinned=Buffer.from((await readFile('android/app/src/main/assets/resource-signing-public.b64','utf8')).trim(),'base64');
const secret=process.env.ASTRAL_RESOURCE_PRIVATE_KEY;if(!secret)throw Error('Existing resource signing secret unavailable');
const key=createPrivateKey(secret);delete process.env.ASTRAL_RESOURCE_PRIVATE_KEY;
const publicKey=createPublicKey(key);if(publicKey.asymmetricKeyType!=='rsa'||publicKey.asymmetricKeyDetails.modulusLength<2048||publicKey.asymmetricKeyDetails.modulusLength>8192||!publicKey.export({format:'der',type:'spki'}).equals(pinned))throw Error('Resource signing key does not match existing Android trust pin');
const now=Date.now(),bytes=await prepareRegistry({sequence:1,issuedAt:now,expiresAt:now+86400000,packages:[]}),signature=sign('sha256',bytes,{key,padding:constants.RSA_PKCS1_PADDING});
if(!verify('sha256',bytes,publicKey,signature))throw Error('Signature self-check failed');
await mkdir(out,{recursive:true,mode:0o700});await writeFile(join(out,'registry.json'),bytes,{flag:'wx'});await writeFile(join(out,'registry.sig'),signature,{flag:'wx'});console.log('AEL_INITIAL_REGISTRY_SIGNED sequence=1 entries=0 pin='+createHash('sha256').update(pinned).digest('hex'));
