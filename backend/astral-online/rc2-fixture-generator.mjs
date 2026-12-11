import {generateKeyPairSync,createHash,sign} from 'node:crypto';import {mkdir,writeFile} from 'node:fs/promises';import {resolve,join} from 'node:path';import {createRequire} from 'node:module';import {prepareIsolatedCatalog} from './equipment-update-catalog.mjs';
const require=createRequire(import.meta.url),E=require('../../astral-equipment-studio.js'),P=require('../../astral-equipment-package.js'),U=require('../../astral-equipment-update.js'),V=require('../../astral-equipment-version.js');
export async function buildFixture({output,base,now=Date.now()}){
 const u=new URL(base);if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||!u.pathname.endsWith('/'))throw Error('HTTPS fixture base required');
 const keys=generateKeyPairSync('rsa',{modulusLength:2048}),spki=keys.publicKey.export({type:'spki',format:'der'}),fingerprint=createHash('sha256').update(spki).digest('hex'),packages=[];
 for(const type of E.TYPES){const p=E.template(type,'rc2-test-'+type);p.data.name='【隔离测试】'+type;p.revision=1;packages.push(Buffer.from(JSON.stringify(await P.create(p))))}
 const c=await prepareIsolatedCatalog({mode:'isolated',sequence:1,issuedAt:now,expiresAt:now+86400000,packages}),w=Buffer.from(U.canonical({policy:V.POLICY,schema:1,sequence:1,issuedAt:now,expiresAt:now+86400000,withdrawals:[]}));
 await mkdir(join(output,'feed','packages'),{recursive:true});
 for(const [name,bytes] of c.files)await writeFile(join(output,'feed',name),bytes);
 for(const [name,bytes] of [['catalog',c.signingBytes],['withdrawals',w]]){await writeFile(join(output,'feed',name+'.json'),bytes);await writeFile(join(output,'feed',name+'.sig'),sign('sha256',bytes,keys.privateKey))}
 const config={policy:'astral-rc2-test-feed-v1',base:u.href,publicKeySpki:spki.toString('base64'),fingerprint};
 await writeFile(join(output,'fixture-config.json'),JSON.stringify(config,null,2));return config;
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(new URL(import.meta.url).pathname)){const [output,base]=process.argv.slice(2);if(!output||!base)throw Error('usage: generator OUTPUT HTTPS_BASE');await buildFixture({output,base});}
