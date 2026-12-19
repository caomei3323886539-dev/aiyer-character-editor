// Offline operator preparation. A rollback is a new forward revision with new
// resource and Owner evidence. Nothing here updates a player or catalog row.
import {createHash} from 'node:crypto';
import {canonicalBytes,readApprovedResourcePackage} from '../official-resource-authority.mjs';
import {GROWTH_ENGINE} from '../growth-profile.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const sha=/^[a-f0-9]{64}$/;
function pinned(b,expected){
 if(typeof expected!=='string'||!sha.test(expected)||!Buffer.isBuffer(b)||b.length>4_000_000||hash(b)!==expected)
  throw Error('ROLLBACK_ARCHIVE_PIN_MISMATCH');
 const pkg=readApprovedResourcePackage(b);
 if(!canonicalBytes(pkg).equals(b))throw Error('ROLLBACK_ARCHIVE_NOT_CANONICAL');
 return pkg;
}
// Pins and current revision must come from the trusted server's release
// history, not uploaded request JSON. No arbitrary historical revision jump.
export function prepareForwardRollback({characterId,expectedCurrentRevision,currentBytes,currentSha256,
 previousBytes,previousSha256}){
 const current=pinned(currentBytes,currentSha256),prior=pinned(previousBytes,previousSha256);
 if(!Number.isSafeInteger(expectedCurrentRevision)||expectedCurrentRevision<2||expectedCurrentRevision>=2147483647||
    current.revision!==expectedCurrentRevision||prior.revision!==current.revision-1||
    current.characterId!==characterId||prior.characterId!==characterId)
  throw Error('ROLLBACK_HISTORY_MISMATCH');
 if(current.battleConfig.engine!==GROWTH_ENGINE||prior.battleConfig.engine!==GROWTH_ENGINE)
  throw Error('ROLLBACK_ENGINE_REQUIRES_INDEPENDENT_REVIEW');
 const revision=current.revision+1;
 const pkg={...prior,revision,assets:prior.assets.map(a=>({...a,
  path:'assets/character/official/'+characterId+'/r'+revision+'/'+a.kind+'.png'}))};
 const bytes=canonicalBytes(pkg);
 // Apply the unchanged standard package checks to the new revision.
 readApprovedResourcePackage(bytes);
 const evidence={schema:'acd-forward-rollback-plan/1',characterId,fromRevision:current.revision,
  restoreSourceRevision:prior.revision,proposedRevision:revision,currentSha256,previousSha256,
  candidatePackageSha256:hash(bytes)};
 return {evidence,planSha256:hash(canonicalBytes(evidence)),candidateBytes:bytes,
  assetCopies:prior.assets.map((a,i)=>({from:a.path,to:pkg.assets[i].path,bytes:a.bytes,sha256:a.sha256})),
  productionMutation:false,status:'ROLLBACK_DRAFT_NOT_SIGNED',requiresNewSignedResources:true,requiresNewOwnerApproval:true};
}
