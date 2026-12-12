// Server-only. tx.query and the event lookup must use the caller's single PostgreSQL transaction.
const rewards=new Set(['QUEST_REWARD','BOSS_REWARD','EVENT_REWARD','MAIL_CLAIM','ADMIN_GRANT']);
const growth=new Set(['CHARACTER_EXP','CHARACTER_ASCENSION','MAGIC_RANK','SKILL_UPGRADE','WEAPON_EXP','WEAPON_ASCENSION']);
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const validId=x=>typeof x==='string'&&uuid.test(x);
const validKey=x=>typeof x==='string'&&/^[a-zA-Z0-9_./:-]{1,120}$/.test(x);
const deny=()=>{throw Error('AMI authority: invalid entitlement')};

async function issue(tx,user,kind,review,target=null,slot=null){
 if(!validId(user)||review.userId!==user||review.kind!==kind||review.approved!==true||
    !validId(review.policyId)||!validKey(review.sourceId)||typeof review.expiresAt!=='string'||
    !Number.isFinite(Date.parse(review.expiresAt)))deny();
 // Do not let a change of event policy turn a reward into a charge, or vice versa.
 // The validated source ID is independent of session, transport retries and ticket resubmission.
 const {rows}=await tx.query(
  `select astral_game_private.ami_issue($1::uuid,$2,p.policy_id,$3::timestamptz,$4::text,$5::integer) as id
   from astral_game_private.ami_policy p cross join astral_game_private.ami_control c
   where c.singleton and c.enabled and p.enabled and p.policy_id=$6::uuid and p.kind=$7`,
  [user,kind+':'+review.sourceId,review.expiresAt,target,slot,review.policyId,kind]
 );
 if(!rows.length)return null;
 if(rows.length!==1||!validId(rows[0].id))deny();
 return rows[0].id;
}

// Never accept a client-supplied completion, price, reward quantity, target owner or policy.
export async function reviewedReward(tx,user,kind,eventId){
 if(!rewards.has(kind)||!validKey(eventId)||!validId(user))deny();
 const review=await tx.lockRewardEvent(user,kind,eventId);
 if(!review)return null;
 if(review.eventId!==eventId||review.completed!==true||review.revoked!==false)deny();
 if(kind==='ADMIN_GRANT'&&(!validId(review.operatorId)||review.operatorAuthorized!==true||
    review.mfaVerified!==true||review.auditRecorded!==true))deny();
 return issue(tx,user,kind,review);
}

export async function reviewedGrowth(tx,user,kind,target,slot=null){
 if(!growth.has(kind)||!validId(user))deny();
 if(kind.startsWith('WEAPON_')?!validId(target):typeof target!=='string'||!/^CHR-[0-9]{6}$/.test(target))deny();
 if(kind==='SKILL_UPGRADE'?(!Number.isInteger(slot)||slot<1||slot>4):slot!==null)deny();
 const review=await tx.lockGrowthOffer(user,kind,target,slot);
 if(!review)return null;
 if(review.target!==target||review.slot!==slot)deny();
 return issue(tx,user,kind,review,target,slot);
}
