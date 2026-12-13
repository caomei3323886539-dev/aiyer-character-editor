import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const apikey=readFileSync('astral-account-client.js','utf8').match(/PUBLIC_KEY='(sb_publishable_[A-Za-z0-9_-]+)'/)?.[1]
assert(apikey?.startsWith('sb_publishable_'),'Missing hosted public key')
const root='https://pzpqkcaqqkkglvbatosc.supabase.co'
const get=(path,method='GET')=>fetch(root+path,{method,headers:{apikey,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(15000),body:method==='POST'?'{}':undefined})
const health=await get('/auth/v1/health')
assert.equal(health.status,200)
assert((await health.json()).version)
for(const path of ['/auth/v1/user','/rest/v1/rpc/astral_operator_status']){
 const res=await get(path,path.includes('rpc')?'POST':'GET')
 assert([401,403].includes(res.status),'Unexpected anonymous response '+res.status)
}
