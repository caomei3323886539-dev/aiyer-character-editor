import {makeAuth} from '../publisher-runtime.mjs'
import assert from 'node:assert/strict'
const id='00000000-0000-4000-8000-000000000001'
const token=aal=>'fixture.'+Buffer.from(JSON.stringify({sub:id,session_id:id,aal,exp:Math.floor(Date.now()/1000)+60})).toString('base64url')+'.fixture'
let active=true,authority='owner'
const auth=makeAuth({publicKey:'sb_publishable_fixture',requireMfa:true,fetcher:async url=>{
const routes={'/auth/v1/user':{id,role:'authenticated',email_confirmed_at:'2026-01-01',is_anonymous:false,factors:[{factor_type:'totp',status:'verified'}]},'/rest/v1/rpc/astral_account':{user_id:id,status:'active',authority},'/rest/v1/rpc/astral_operator_status':{schemaVersion:1,authority,sessionActive:active,mfaSession:true,totpBound:true}}
return Response.json(routes[new URL(url).pathname])
}})
assert.equal((await auth(token('aal2'))).id,id)
await assert.rejects(auth(token('aal1')))
active=false
await assert.rejects(auth(token('aal2')))
active=true;authority='player'
await assert.rejects(auth(token('aal2')))
console.log('Gateway MFA, session, role fixtures PASS')
