import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {project} from './projection.mjs'
import {validatePackage} from '../publisher.mjs'
const digest='c878bc20eb0ee4aec7260bc976ec83940644001531be48ea1368aab67e8f51c4'
const pkg=await readFile(new URL('../../../official-characters/CHR-900001/r1/package.json',import.meta.url))
if(createHash('sha256').update(pkg).digest('hex')!==digest)throw Error('Wrong Slaytia revision')
const p=JSON.parse(pkg)
validatePackage(p)
// Trusted server dependencies only. Identity is derived from the authenticated session.
export function createSlaytiaReader({authenticate,db}){
 return async function read(accessToken){
  const u=await authenticate(accessToken)
  if(!u?.id||u.role!=='authenticated'||u.is_anonymous!==false||!u.email_confirmed_at)throw Error('Login required')
  const {rows}=await db.query('select * from astral_game_private.slaytia_r1_state($1::uuid)',[u.id])
  const s=rows[0]
  if(rows.length!==1||s.package_hash!==digest||!Array.isArray(s.unlocked)||new Set(s.unlocked).size!==s.unlocked.length||!Number.isInteger(s.breakthrough))throw Error('Unverified character state')
  return project(p,s.level,s.unlocked,s.breakthrough)
 }
}
