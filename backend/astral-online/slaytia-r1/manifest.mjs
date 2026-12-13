import {readFile} from 'node:fs/promises'
import {canonicalBytes} from '../official-resource-authority.mjs'
import {verifyAssets} from '../publisher.mjs'
const pkg=JSON.parse(await readFile('official-characters/CHR-900001/r1/package.json'))
await verifyAssets(pkg,'.')
const m=JSON.parse(await readFile(process.argv[2]))
const version=Number(process.argv[3])
if(m.schema!==1||!Number.isSafeInteger(m.clientVersionCode)||m.clientVersionCode<231||!Number.isSafeInteger(version)||version<=m.resourceVersion)throw Error('Invalid build or resource version')
const entries=new Map()
for(const f of m.files){
 if(entries.has(f.path)||!f.path.startsWith('assets/')||f.path.includes('..')||!Number.isSafeInteger(f.size)||f.size<1||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('Bad inventory')
 entries.set(f.path,f)
}
for(const {path,bytes:size,sha256} of pkg.assets){
 const old=entries.get(path)
 if(old&&(old.size!==size||old.sha256!==sha256))throw Error('Conflicting R1 asset')
 entries.set(path,{path,size,sha256})
}
m.files=[...entries.values()].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)
m.resourceVersion=version
if(m.files.length>10000||m.files.reduce((n,f)=>n+f.size,0)>250000000)throw Error('Over budget')
process.stdout.write(canonicalBytes(m))
