#!/usr/bin/env node
/* Offline ACP resource manifest builder/verifier. Never uploads or changes character files. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),P=require('../astral-character-protocol.js'),R=require('../astral-character-resources.js');
const root=await fs.realpath(process.cwd());
async function readJson(file){const s=await fs.stat(file);if(!s.isFile()||s.size>20*1024*1024)throw Error('JSON文件无效或过大');return JSON.parse(await fs.readFile(file,'utf8'))}
async function locate(rel){const absolute=path.resolve(root,rel);if(!absolute.startsWith(root+path.sep))throw Error('路径超出仓库');let current=root;for(const part of rel.split('/')){current=path.join(current,part);const s=await fs.lstat(current);if(s.isSymbolicLink())throw Error('不允许符号链接：'+rel)}const real=await fs.realpath(absolute);if(real!==absolute)throw Error('路径不一致');return real}
async function bytes(rel,max,exact=false){const p=await locate(rel),s=await fs.stat(p);if(!s.isFile()||s.size<1||s.size>max||(exact&&s.size!==max))throw Error('文件大小异常：'+rel);const b=await fs.readFile(p);if(b.length!==s.size)throw Error('读取期间文件变化');return b}
async function build(record,revision){const m=await R.create(record,revision);for(const [role,rule] of Object.entries(R.ROLES)){const found=[];for(const ext of rule.extensions){const rel=R.pathFor(m.resourceId,role,ext);try{await locate(rel);found.push(ext)}catch(e){if(e.code!=='ENOENT')throw e}}if(found.length>1)throw Error('同一用途存在多个文件：'+role);if(found.length){const ext=found[0];m.files.push(await R.entry(m.resourceId,role,ext,await bytes(R.pathFor(m.resourceId,role,ext),rule.maxBytes)))}}return m}
async function main(){const [cmd,a,b,c]=process.argv.slice(2);if(cmd==='verify'&&a&&!b){const m=await readJson(a),r=await R.verify(m,(rel,size)=>bytes(rel,size,true));console.log(JSON.stringify(r,null,2));if(!r.readyForAssetReview)process.exitCode=1;return}
 if(!['template','build'].includes(cmd)||!a||!b)throw Error('用法: node tools/acp-resources.mjs template|build <角色JSON> <输出JSON> [资源版本]；或 verify <清单JSON>（仓库根目录运行）');
 const record=P.decode(await readJson(a)).record,revision=c===undefined?1:Number(c),m=cmd==='template'?await R.create(record,revision):await build(record,revision);const v=R.validate(m);
 await fs.writeFile(b,JSON.stringify(m,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({output:b,manifestPath:R.manifestPath(m.resourceId),resourceId:m.resourceId,files:m.files.length,missing:v.missing,total:v.total},null,2));
}
try{await main()}catch(e){console.error(e.message);process.exitCode=1}
