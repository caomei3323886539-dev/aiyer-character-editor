// AEL official candidate: bounded RGBA PNG decode, including actual alpha verification.
import {inflateSync} from 'node:zlib';
const table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
export function crc32(b){let c=0xffffffff;for(const v of b)c=table[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0}
function paeth(a,b,c){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c}
export async function probePng(uri){
 const bad=m=>{throw Error('Official equipment PNG: '+m)};
 if(typeof uri!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(uri)||uri.length>1048600)bad('encoding');
 const bytes=Buffer.from(uri.slice(22),'base64');if(bytes.length<57||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))bad('signature');
 let p=8,w=0,h=0,phase=0;const parts=[],seen=new Set(),meta=new Map([['sRGB',1],['gAMA',4],['cHRM',32],['pHYs',9]]);
 while(p<bytes.length){if(p+12>bytes.length)bad('truncated');const n=bytes.readUInt32BE(p),end=p+12+n;if(end>bytes.length)bad('length');const type=bytes.toString('ascii',p+4,p+8),v=bytes.subarray(p+8,p+8+n);if(crc32(bytes.subarray(p+4,p+8+n))!==bytes.readUInt32BE(p+8+n))bad('CRC');
 if(!phase){if(type!=='IHDR'||n!==13)bad('IHDR');w=v.readUInt32BE(0);h=v.readUInt32BE(4);if(!w||!h||w>1024||h>1024||v[8]!==8||v[9]!==6||v[10]||v[11]||v[12])bad('requires noninterlaced RGBA8');phase=1}
 else if(type==='IDAT'){if(phase!==1&&phase!==2)bad('IDAT order');phase=2;parts.push(v)}
 else if(type==='IEND'){if(phase!==2||n||end!==bytes.length)bad('IEND');phase=3}
 else if(meta.has(type)){if(phase!==1||seen.has(type)||n!==meta.get(type))bad('metadata');seen.add(type)}
 else bad('unsupported chunk '+type);p=end}
 if(phase!==3||!parts.length)bad('incomplete');const row=w*4,expected=(row+1)*h,compressed=Buffer.concat(parts);let decoded;try{const out=inflateSync(compressed,{maxOutputLength:expected,info:true});if(out.engine.bytesWritten!==compressed.length)bad('trailing data');decoded=out.buffer}catch{bad('inflate')};if(decoded.length!==expected)bad('raster length');
 let previous=new Uint8Array(row),zero=false,visible=false;for(let y=0;y<h;y++){const offset=y*(row+1),f=decoded[offset];if(f>4)bad('filter');const current=new Uint8Array(row);for(let i=0;i<row;i++){const a=i>=4?current[i-4]:0,b=previous[i],c=i>=4?previous[i-4]:0;current[i]=(decoded[offset+i+1]+(f===0?0:f===1?a:f===2?b:f===3?Math.floor((a+b)/2):paeth(a,b,c)))&255;if(i%4===3){zero||=current[i]===0;visible||=current[i]>0}}previous=current}
 return {width:w,height:h,transparent:zero&&visible}
}
