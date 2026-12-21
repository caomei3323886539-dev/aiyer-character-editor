/* V5.7.9: bounded, transient decoded background textures, source artwork remains unchanged. */
(function(){
'use strict';
const profiles=Object.freeze({low:Object.freeze({edge:640,pixels:409600}),medium:Object.freeze({edge:1024,pixels:1048576}),high:Object.freeze({edge:1536,pixels:2359296}),ultra:Object.freeze({edge:3072,pixels:6291456})});
function dimensions(w,h,quality){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<=0||h<=0)throw Error('Invalid texture dimensions');
 const p=profiles[quality]||profiles.high,scale=Math.min(1,p.edge/w,p.edge/h,Math.sqrt(p.pixels/w/h));
 return {width:Math.max(1,Math.floor(w*scale)),height:Math.max(1,Math.floor(h*scale))}
}
function pngDimensions(buffer){
 const u=new Uint8Array(buffer),v=new DataView(buffer);
 if(u.length<24||![137,80,78,71,13,10,26,10].every((x,i)=>u[i]===x)||String.fromCharCode(...u.slice(12,16))!=='IHDR')throw Error('Invalid background PNG');
 const width=v.getUint32(16),height=v.getUint32(20);if(!width||!height)throw Error('Invalid PNG size');return {width,height}
}
function imageDimensions(buffer){
 const u=new Uint8Array(buffer);
 if(u[0]===137)return pngDimensions(buffer);
 const ascii=(start,end)=>String.fromCharCode(...u.slice(start,end));
 if(u.length<30||ascii(0,4)!=='RIFF'||ascii(8,12)!=='WEBP')throw Error('Invalid background image');
 const type=ascii(12,16);
 let width,height;
 if(type==='VP8 '&&u[23]===0x9d&&u[24]===1&&u[25]===0x2a){
  width=(u[26]|u[27]<<8)&0x3fff;height=(u[28]|u[29]<<8)&0x3fff
 }else if(type==='VP8L'&&u[20]===0x2f){
  width=1+(u[21]|(u[22]&63)<<8);height=1+((u[22]>>6)|u[23]<<2|(u[24]&15)<<10)
 }else if(type==='VP8X'){
  width=1+(u[24]|u[25]<<8|u[26]<<16);height=1+(u[27]|u[28]<<8|u[29]<<16)
 }
 if(!width||!height)throw Error('Invalid WebP size');
 return {width,height}
}
function release(items){for(const item of items||[])try{item.close()}catch{}}
function createCache(load){
 let current=null,generation=0,pending=null;
 function clear(){generation++;pending=null;release(current?.items);current=null}
 async function select(files,quality){
  const key=JSON.stringify([files,quality]);if(current?.key===key){if(pending&&pending.key!==key){generation++;pending=null}return current}
  if(pending?.key===key)return pending.promise;
  const token=++generation;
  const promise=(async()=>{const items=[];try{
   for(const file of files){const item=await load(file,quality);items.push(item);if(token!==generation){release(items);return null}}
   if(token!==generation){release(items);return null}
   const previous=current;current={key,quality,files:files.slice(),items};release(previous?.items);return current
  }catch(e){release(items);if(token!==generation)return null;throw e}finally{if(pending?.token===token)pending=null}})();
  pending={key,token,promise};return promise
 }
 return Object.freeze({select,clear,current:()=>current})
}
async function decode(file,quality){
 if(typeof createImageBitmap!=='function')throw Error('Bitmap decoding unavailable');
 const response=await fetch(file);if(!response.ok)throw Error('Background source unavailable');
 const blob=await response.blob(),source=imageDimensions(await blob.slice(0,30).arrayBuffer()),size=dimensions(source.width,source.height,quality);
 const bitmap=await createImageBitmap(blob,{resizeWidth:size.width,resizeHeight:size.height,resizeQuality:'high'});
 if(bitmap.width!==size.width||bitmap.height!==size.height){bitmap.close();throw Error('Texture resize not supported')}
 return bitmap
}
const api=Object.freeze({profiles,dimensions,pngDimensions,imageDimensions,createCache,decode});
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
window.AstralTexture=api;
})();
