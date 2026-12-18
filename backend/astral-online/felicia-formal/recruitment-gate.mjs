// Server-side preflight only. Does not debit a wallet, grant role ownership or enable pools.
const FID='CHR-900002',POOL='limited-felicia-s1';
const candidate='6fa086aec2556c9bd5ed15394bc10e7a72f4586fba2d83f811da54d281aed775';
const engine='024678bf0a54f5dcf4b9e630276e34a62fab6c249c504f82a5bc17c77b898b09';
const id=/^CHR-[0-9]{6}$/;
export function feliciaRecruitmentPreflight(config,{publishedRows=[],transactionVerified=false,operationApproval=false}={}){
 const p=config?.pools?.find(x=>x.id===POOL);
 if(!p||p.name!=='月下秘卷的灵魂回响'||p.ticket_item!=='astral_ticket'||
    p.pity?.qualifying_character_key!=='felicia'||p.pity.draw!==80||
    p.pity.carry_over!=='same_official_character_rerun_only'||p.pity.soft_start!==61||p.pity.increment_bp!==200||
    p.milestone?.character_key!=='felicia'||p.milestone.total_draws!==120||p.milestone?.quantity!==10||p.milestone.carry_over!==false||
    config.roster?.find(x=>x.key==='felicia')?.official_id!==FID||
    p.groups?.[0]?.character_keys?.join()!=='felicia'||p.groups[0].weight_bp!==150||
    p.groups.reduce((sum,x)=>sum+x.weight_bp,0)!==10000)throw Error('FELICIA_POOL_INVALID');
 const published=new Map(publishedRows.filter(row=>row.status==='published').map(row=>[row.character_id,row]));
 const gaps=[];
 const used=new Set();
 for(const key of p.groups.flatMap(x=>x.character_keys)){
  const row=config.roster.find(x=>x.key===key);
  if(!row||!id.test(row.official_id??'')||!published.has(row.official_id)){gaps.push(key);continue;}
  if(used.has(row.official_id))throw Error('FELICIA_POOL_DUPLICATE_ROLE');
  used.add(row.official_id);
 }
 const f=published.get(FID);
 const validFelicia=f?.revision===1&&f.battle_config?.engine==='APB-extension/1'&&
   f.battle_config.candidateSha256===candidate&&f.battle_config.engineSha256===engine;
 return {pool:p.id,role:FID,
  mode:'preflight-only',
  openReady:validFelicia&&gaps.length===0&&transactionVerified===true&&operationApproval===true,
  blockers:[...(!validFelicia?['FELICIA_FORMAL_PUBLICATION_REQUIRED']:[]),
   ...(gaps.length?['UNPUBLISHED_POOL_SLOTS']:[]),
   ...(!transactionVerified?['ACCOUNT_SETTLEMENT_NOT_VERIFIED']:[]),
   ...(!operationApproval?['POOL_OPEN_APPROVAL_REQUIRED']:[])],
  unresolvedSlots:gaps};
}
