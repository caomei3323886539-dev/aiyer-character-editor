import M from './engine.js'
import R from './replay.js'
import {randomUUID,randomInt,createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
const check=(v,msg)=>{if(!v)throw Error(msg)}
const sha=s=>createHash('sha256').update(s).digest('hex')
export const digest=o=>sha(M.canonical(o))
const source=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const runtime=source('../vendor/astral-portrait-elements.js')+';\nglobalThis.AstralMechanismTemplates='+source('templates.json')+';\n'+source('engine.js')+';\n'+source('replay.js')+';\n'
check(runtime+'\n'===source('../edge/runtime.js'),'runtime mismatch')
const engine=sha(runtime)
// Use an authenticated server principal, never a user_id from request JSON.
// transaction(cb) must pin one connection until COMMIT or ROLLBACK.
export function service(transaction,policies){
 const rules=structuredClone(policies)
 async function read(tx,user,ids,stage){
 check(Array.isArray(ids)&&ids.length>=1&&ids.length<=4&&new Set(ids).size===ids.length&&ids.every(x=>typeof x==='string'&&/^CHR-\d{6}$/.test(x)),'roster')
 check(typeof stage==='string'&&Object.hasOwn(rules,stage),'stage')
 const policy=rules[stage],units=[]
 check(policy.enabled===true&&policy.engine===engine,'engine')
 const account=await tx.query("select user_id from astral_online.accounts where user_id=$1 and status='active' for share",[user])
 check(account.rows.length===1,'account')
 for(const id of [...ids].sort()){
 const {rows}=await tx.query(`select p.character_id,p.level,p.breakthrough,c.current_revision,v.battle_config,v.element,i.envelope_sha256
 from astral_online.player_characters p join astral_online.characters c using(character_id)
 join astral_online.character_versions v on v.character_id=c.character_id and v.revision=c.current_revision
 join astral_release_private.issuance i on i.character_id=c.character_id and i.revision=c.current_revision
 where p.user_id=$1 and p.character_id=$2 and c.status='published' and c.published_at<=clock_timestamp() for share of p,c,v,i`,[user,id])
 const row=rows[0]
 check(row&&Object.hasOwn(policy.catalog,id)&&policy.catalog[id].digest===digest([row.current_revision,row.battle_config])&&policy.catalog[id].envelope===row.envelope_sha256,'unapproved')
 const talents=await tx.query('select slot from astral_game_private.character_talent_unlock where user_id=$1 and character_id=$2 order by slot for share',[user,id])
 units[ids.indexOf(id)]={...row,talents:talents.rows.map(x=>Number(x.slot)-1)}
 }
 const [hero,...rest]=units
 const p=M.compile(hero.battle_config.extension)
 check(ids[0]==='CHR-900002'&&p.id===ids[0]&&p.revision===hero.current_revision&&p.element==='暗'&&p.element===hero.element,'profile')
 const allies=rest.map(x=>{
 check(x.character_id==='CHR-900001','support')
 const b=x.battle_config
 const base=b.growth.levels.find(l=>l.level===x.level)?.bare.base
 check(base&&b.skills[0].effects[0].type==='damage'&&b.skills[0].effects[0].percent===100,'support')
 return {...base,adv:{...b.advanced,element:x.element}}
 })
 return {profile:p,options:{level:hero.level,talents:hero.talents,allies,enemies:policy.enemies,events:policy.events||[]},stamp:digest([units,policy]),ids,stage}
 }
 return {
 available(user,stage){
   return transaction(async tx=>{
     try{await read(tx,user,['CHR-900002'],stage);return true}
     catch(e){if(['stage','engine','account','unapproved','profile'].includes(e.message))return false;throw e}
   })
 },
 start(user,input){
 check(input&&Object.keys(input).sort().join(',')==='ids,stage','fields')
 const {ids,stage}=structuredClone(input)
 return transaction(async tx=>{
 const data=await read(tx,user,ids,stage)
 const battleId=randomUUID()
 data.options.seed=randomInt(1,4294967296)
 M.get(data.profile.mechanism).create(data.profile,data.options)
 await tx.query("insert into astral_match_private.matches(id,player,snapshot,expires) values($1,$2,$3,clock_timestamp()+interval '15 minutes')",[battleId,user,JSON.stringify(data)])
 return {battleId,profile:data.profile,options:data.options}
 })
 },
 finish(user,input){
 const req=structuredClone(input)
 check(req&&typeof req.battleId==='string'&&Array.isArray(req.commands)&&req.commands.length<=200&&JSON.stringify(req).length<=16384,'input')
 return transaction(async tx=>{
 const {rows}=await tx.query('select *,expires>clock_timestamp() as valid from astral_match_private.matches where id=$1 and player=$2 for update',[req.battleId,user])
 const row=rows[0],hash=digest(req)
 check(row,'owner')
 if(row.receipt){check(row.digest===hash,'conflict');return row.receipt}
 check(row.valid,'expired')
 const s=row.snapshot,live=await read(tx,user,s.ids,s.stage)
 check(live.stamp===s.stamp,'stale')
 live.options.seed=s.options.seed
 check(digest(live)===digest(s),'snapshot')
 const result=R.adjudicate({...live,battleId:row.id},req)
 let pending=false
 if(result.outcome==='win'&&rules[s.stage].reward){
 const claim=await tx.query('insert into astral_match_private.claims(player,stage,match_id,reward) values($1,$2,$3,$4) on conflict(player,stage) do nothing returning match_id',[user,s.stage,row.id,JSON.stringify(rules[s.stage].reward)])
 pending=claim.rows.length===1
 }
 const receipt={battleId:row.id,result,pending,credited:false}
 const done=await tx.query('update astral_match_private.matches set receipt=$1,digest=$2 where id=$3 and expires>clock_timestamp() returning id',[JSON.stringify(receipt),hash,row.id])
 check(done.rows.length,'expired')
 return receipt
 })
 }}
}
export const engineDigest=engine
