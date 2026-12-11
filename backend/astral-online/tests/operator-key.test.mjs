import test from 'node:test';import assert from 'node:assert/strict';import {generateKeyPairSync,createHash} from 'node:crypto';import {authorityFingerprint} from '../operator-key.mjs';
test('offline key inspection accepts separate strong public RSA and rejects resource key or weak key',()=>{
 const resource=generateKeyPairSync('rsa',{modulusLength:3072}).publicKey;
 const a=generateKeyPairSync('rsa',{modulusLength:3072}).publicKey;
 const pem=k=>k.export({format:'pem',type:'spki'});
 assert.equal(authorityFingerprint(pem(a),resource),createHash('sha256').update(a.export({format:'der',type:'spki'})).digest('hex'));
 assert.throws(()=>authorityFingerprint(pem(resource),resource),/differ/);
 assert.throws(()=>authorityFingerprint(pem(generateKeyPairSync('rsa',{modulusLength:2048}).publicKey),resource),/3072/);
 assert.throws(()=>authorityFingerprint(pem(generateKeyPairSync('ec',{namedCurve:'prime256v1'}).publicKey),resource),/RSA/);
});
