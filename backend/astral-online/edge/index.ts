import {makeHandler} from './edge-handler.mjs';
const readKey=(dict:string,legacy:string)=>{try{const v=JSON.parse(Deno.env.get(dict)||'{}').default;if(typeof v==='string'&&v)return v}catch{}return Deno.env.get(legacy)||''};
Deno.serve(makeHandler({url:Deno.env.get('SUPABASE_URL')||'',publicKey:readKey('SUPABASE_PUBLISHABLE_KEYS','SUPABASE_ANON_KEY'),serviceKey:readKey('SUPABASE_SECRET_KEYS','SUPABASE_SERVICE_ROLE_KEY'),allowedOrigins:['https://caomei3323886539-dev.github.io','https://appassets.androidplatform.net']}));
