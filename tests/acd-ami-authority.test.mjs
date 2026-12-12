import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {reviewedReward,reviewedGrowth} from '../backend/astral-online/ami-authority.mjs';
import {createAuthority} from '../backend/astral-online/acd-game-authority.mjs';
const user=randomUUID(),policyId=randomUUID(),action=randomUUID(),eventId=randomUUID();
const base={userId:user,policyId,approved:true,sourceId:'verified-1',expiresAt:'2030-01-01T00:00:00Z'};
function fixture(){
 const calls=[];
 const tx={
  query:async(sql,params)=>{calls.push(params);assert.match(sql,/ami_issue/);return {rows:[{id:action}]}},
  lockRewardEvent:async(u,kind,id)=>({...base,kind,eventId:id,completed:true,revoked:false}),
  lockGrowthOffer:async(u,kind,target,slot)=>({...base,kind,target,slot})
 };
 const authority=createAuthority({authenticate:async()=>({id:user,active:true,sessionActive:true}),
  transaction:fn=>fn(tx),reviewBattle:async()=>({verified:true,victory:true})});
 return {tx,authority,calls};
}
test('only reviewed source ID and policy are forwarded, admin needs separate authorization',async()=>{
 const {tx,calls,authority}=fixture();
 for(const kind of ['MAIL_CLAIM','EVENT_REWARD','QUEST_REWARD']){
  const r=await authority.reward('token',{kind,eventId,amount:999999,policyId:randomUUID()});
  assert.equal(r.materialAction,action);
  assert.deepEqual(calls.at(-1),[user,kind+':verified-1',base.expiresAt,null,null,policyId,kind]);
 }
 await assert.rejects(authority.reward('token',{kind:'BOSS_REWARD',eventId}),/battle review/);
 await assert.rejects(reviewedReward(tx,user,'ADMIN_GRANT',eventId));
 const original=tx.lockRewardEvent;
 tx.lockRewardEvent=async(...args)=>({...await original(...args),operatorId:randomUUID(),operatorAuthorized:true,mfaVerified:true,auditRecorded:true});
 assert.equal(await reviewedReward(tx,user,'ADMIN_GRANT',eventId),action);
 assert.equal(calls.length,4);
});
test('mismatched owner, missing eligibility and forged target fail closed',async()=>{
 const {tx,calls}=fixture();
 tx.lockRewardEvent=async()=>null;
 assert.equal(await reviewedReward(tx,user,'MAIL_CLAIM',eventId),null);
 tx.lockRewardEvent=async()=>({...base,kind:'MAIL_CLAIM',eventId,userId:randomUUID(),completed:true,revoked:false});
 await assert.rejects(reviewedReward(tx,user,'MAIL_CLAIM',eventId));
 await assert.rejects(reviewedGrowth(tx,user,'SKILL_UPGRADE','CHR-000001',5));
 await assert.rejects(reviewedGrowth(tx,user,'WEAPON_EXP','local-weapon'));
 assert.equal(calls.length,0);
});
test('verified boss result consumes the reviewed ticket and offers a claim only',async()=>{
 const {tx,authority,calls}=fixture();
 const snapshot={stage:{rewardKind:'BOSS_REWARD'}};
 const digest=createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
 tx.lockBattle=async()=>({user,expires:Date.now()+60000,digest,snapshot});
 let consumed=false;
 tx.consumeBattle=async()=>{consumed=true};
 const result=await authority.finish('token',{ticket:eventId,actions:[]});
 assert.ok(consumed);assert.equal(result.rewardGranted,false);assert.equal(result.materialAction,action);
 assert.equal(calls.length,1);
});
test('ACD growth returns a pending offer, never an independent debit',async()=>{
 const {tx,authority,calls}=fixture();
 tx.lockOwned=async()=>({character_id:'CHR-000001',level:1,breakthrough:0});
 const r=await authority.grow('token',{characterId:'CHR-000001',operation:'level'});
 assert.deepEqual(r,{materialAction:action,preview:{level:2,breakthrough:0}});
 assert.equal(calls[0][3],'CHR-000001');
 assert.equal((await authority.materialGrowth('token',{kind:'SKILL_UPGRADE',target:'CHR-000001',slot:2})).materialAction,action);
 assert.equal(calls[1][4],2);
});
