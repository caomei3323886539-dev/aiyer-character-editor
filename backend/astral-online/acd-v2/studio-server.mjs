// Staging-only Node ingress. Let the staging reverse proxy handle HTTPS;
// bind this process only to localhost and never mount it in a production Site.
import {createServer} from 'node:http';
import {once} from 'node:events';
import {makeHostedAcceptanceStudio} from './studio-db.mjs';

const routes=new Set(['/acd-v2/owner/review','/acd-v2/owner/confirm']);
const forwarded=['origin','content-type','authorization'];
const limit=2048;
function reject(res,status,error){
 res.writeHead(status,{'content-type':'application/json','cache-control':'no-store',
  'x-content-type-options':'nosniff',connection:'close'});
 res.end(JSON.stringify({error}));
}
export async function listenAcceptanceStudio({origin,handle,port=0}){
 if(typeof origin!=='string'||typeof handle!=='function'||!Number.isInteger(port)||port<0||port>65535)
  throw Error('STUDIO_INVALID_LISTENER_CONFIG');
 const target=new URL(origin);
 if(target.protocol!=='https:'||target.origin!==origin)throw Error('STUDIO_INVALID_LISTENER_CONFIG');
 const server=createServer({maxHeaderSize:12288,requestTimeout:10000,headersTimeout:5000,
  connectionsCheckingInterval:1000,keepAliveTimeout:1500},async(req,res)=>{
  try{
   if(!routes.has(req.url))return reject(res,404,'NOT_FOUND');
   if(req.method!=='POST')return reject(res,405,'METHOD_NOT_ALLOWED');
   if(req.headersDistinct['content-encoding'])return reject(res,415,'UNSUPPORTED_CONTENT_ENCODING');
   const headers=new Headers();
   for(const name of forwarded){
    const values=req.headersDistinct[name]??[];
    if(values.length>1)return reject(res,400,'INVALID_REQUEST');
    if(values.length===1)headers.set(name,values[0]);
   }
   const length=req.headers['content-length'];
   if(length!==undefined&&Number(length)>limit)return reject(res,413,'REQUEST_TOO_LARGE');
   const pieces=[];
   let size=0;
   for await(const part of req.iterator({destroyOnReturn:false})){
    size+=part.length;
    if(size>limit)return reject(res,413,'REQUEST_TOO_LARGE');
    pieces.push(part);
   }
   // Start from a configured, trusted HTTPS origin and two literal paths.
   // The request Host and forwarding headers cannot steer the controller.
   const response=await handle(new Request(origin+req.url,{method:'POST',headers,body:Buffer.concat(pieces,size)}));
   const bytes=Buffer.from(await response.arrayBuffer());
   res.writeHead(response.status,{'content-type':'application/json','cache-control':'no-store',
    'x-content-type-options':'nosniff','content-length':bytes.length});
   res.end(bytes);
  }catch{
   if(!res.headersSent&&!res.destroyed)reject(res,503,'ACCEPTANCE_SERVICE_UNAVAILABLE');
   else res.destroy();
  }
 });
 server.maxConnections=32;
 server.listen({host:'127.0.0.1',port,exclusive:true});
 await once(server,'listening');
 let closing;
 const close=()=>closing??=new Promise((resolve,reject)=>{
  server.close(err=>err?reject(err):resolve());
  server.closeIdleConnections();
 });
 return {localOrigin:'http://127.0.0.1:'+server.address().port,close};
}

export async function serveHostedAcceptanceStudio({port,...config}){
 const app=makeHostedAcceptanceStudio(config);
 let listener;
 try{listener=await listenAcceptanceStudio({origin:config.origin,handle:app.handle,port})}
 catch(err){await app.close();throw err}
 let closing;
 return {localOrigin:listener.localOrigin,close:()=>closing??=(async()=>{
  try{await listener.close()}finally{await app.close()}
 })()};
}
