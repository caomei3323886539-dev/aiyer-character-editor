// Trusted server orchestration only. No HTTP route or production grants.
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {battleInputs} from './advanced-profile.mjs';
import {validateProgress} from './growth-profile.mjs';
const fail=x=>{throw Error('ACD authority: '+x)};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const id=/^CHR-[0-9]{6}$/;
export function officialSnapshot(character,owned){if(!character||!owned||!id.test(character.character_id)||owned.character_id!==character.character_id)fail('ownership');validateProgress(owned.level,owned.breakthrough);return {characterId:character.character_id,revision:character.revision,level:owned.level,breakthrough:owned.breakthrough,...battleInputs(character.battle_config,character.element,{level:owned.level,breakthrough:owned.breakthrough})}}
export function createAuthority({authenticate,transaction,reviewBattle,now=Date.now}){
if([authenticate,transaction,reviewBattle].some(f=>typeof f!=='function'))fail('trusted dependencies required');
async function actor(token){const a=await authenticate(token);if(!a?.id||a.active!==true||a.sessionActive!==true)fail('session');return a.id}
return Object.freeze({
async start(token,{characterId,stageId}){const user=await actor(token);if(!id.test(characterId)||typeof stageId!=='string'||!stageId)fail('request');return transaction(async tx=>{const owned=await tx.lockOwned(user,characterId),character=await tx.officialCharacter(characterId),stage=await tx.reviewedStage(stageId);if(!stage||stage.enabled!==true)fail('stage');const snapshot={player:officialSnapshot(character,owned),stage:structuredClone(stage),seed:randomBytes(4).readUInt32BE()};const ticket=randomUUID(),expires=now()+300000;await tx.insertBattle({ticket,user,snapshot,digest:hash(snapshot),expires});return {ticket,expires,snapshot:structuredClone(snapshot)}})},
async finish(token,{ticket,actions}){const user=await actor(token);if(typeof ticket!=='string'||!Array.isArray(actions)||actions.length>500||actions.some(x=>!Number.isInteger(x)||x<0||x>3))fail('actions');return transaction(async tx=>{const b=await tx.lockBattle(ticket,user);if(!b||b.user!==user||b.consumed||b.expires<=now()||hash(b.snapshot)!==b.digest)fail('ticket');const result=await reviewBattle(structuredClone(b.snapshot),actions.slice());if(!result||result.verified!==true)fail('review');await tx.consumeBattle(ticket,user);return {verified:true,rewardGranted:false,result:structuredClone(result)}})},
async grow(token,{characterId,operation}){const user=await actor(token);if(!id.test(characterId)||!['level','breakthrough'].includes(operation))fail('growth request');return transaction(async tx=>{const o=await tx.lockOwned(user,characterId);if(!o||o.character_id!==characterId)fail('ownership');const next={level:o.level+(operation==='level'?1:0),breakthrough:o.breakthrough+(operation==='breakthrough'?1:0)};validateProgress(next.level,next.breakthrough);const cost=await tx.reviewedGrowthCost(operation,o,next);if(!cost)fail('growth policy unavailable');await tx.debitReviewedCost(user,cost);await tx.writeProgress(user,characterId,next);return next})}
})}
