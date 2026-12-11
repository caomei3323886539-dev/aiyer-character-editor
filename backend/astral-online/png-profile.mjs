// Restricted official PNG profile: noninterlaced 8-bit RGB/RGBA.
import {inflateSync} from 'node:zlib';
const sig=Buffer.from([137,80,78,71,13,10,26,10]);
const table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
export function crc32(b){let c=0xffffffff;for(const v of b)c=table[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0}
export function checkPng(bytes,kind){
 const bad=why=>{throw Error('Invalid PNG '+kind+': '+why)};
 if(!Buffer.isBuffer(bytes)||bytes.length<57||bytes.length>20*1024*1024||!bytes.subarray(0,8).equals(sig))bad('signature/size');
 let pos=8,w=0,h=0,channels=0,phase=0;const data=[],seen=new Set();
 const metadata=new Map([['sRGB',1],['gAMA',4],['cHRM',32],['pHYs',9]]);
 while(pos<bytes.length){
  if(bytes.length-pos<12)bad('truncated chunk');
  const n=bytes.readUInt32BE(pos),end=pos+12+n;if(end>bytes.length)bad('truncated data');
  const type=bytes.toString('ascii',pos+4,pos+8),payload=bytes.subarray(pos+8,pos+8+n);
  if(crc32(bytes.subarray(pos+4,pos+8+n))!==bytes.readUInt32BE(pos+8+n))bad('CRC');
  if(phase===0){
   if(type!=='IHDR'||n!==13)bad('IHDR');w=payload.readUInt32BE(0);h=payload.readUInt32BE(4);
   if(w<64||w>4096||h<64||h>4096||w*h>16777216||(kind==='avatar'&&w!==h))bad('dimensions');
   if(payload[8]!==8||![2,6].includes(payload[9])||payload[10]||payload[11]||payload[12])bad('unsupported PNG profile');
   channels=payload[9]===6?4:3;phase=1;
  }else if(type==='IDAT'){if(phase!==1&&phase!==2)bad('IDAT order');phase=2;data.push(payload)}
  else if(type==='IEND'){if(phase!==2||n!==0||end!==bytes.length)bad('IEND');phase=3}
  else if(metadata.has(type)){if(phase!==1||seen.has(type)||n!==metadata.get(type))bad('metadata');seen.add(type);if(type==='sRGB'&&payload[0]>3)bad('sRGB');if(type==='gAMA'&&!payload.readUInt32BE(0))bad('gAMA');if(type==='pHYs'&&payload[8]>1)bad('pHYs')}
  else bad('unsupported chunk '+type);
  pos=end;
 }
 if(phase!==3||!data.length)bad('missing IDAT/IEND');
 const row=w*channels+1,expected=row*h;let decoded;
 try{const compressed=Buffer.concat(data);const out=inflateSync(compressed,{maxOutputLength:expected,info:true});if(out.engine.bytesWritten!==compressed.length)bad('trailing compressed bytes');decoded=out.buffer}catch{bad('invalid compressed raster')}
 if(decoded.length!==expected)bad('raster length');for(let p=0;p<expected;p+=row)if(decoded[p]>4)bad('row filter');
 return {width:w,height:h,channels};
}
