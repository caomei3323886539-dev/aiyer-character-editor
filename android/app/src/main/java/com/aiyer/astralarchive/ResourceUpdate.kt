package com.aiyer.astralarchive

import android.content.Context
import org.json.JSONObject
import java.net.URL
import javax.net.ssl.HttpsURLConnection

class ResourceUpdate(private val context:Context,private val emit:(JSONObject)->Unit){
    private val integrity=ResourceIntegrity(context)
    private val downloader=ResourceDownloader(context)
    private val busy=java.util.concurrent.atomic.AtomicBoolean(false)
    private data class Offer(val raw:ByteArray,val sig:ByteArray,val version:Long,val entries:List<ResourceDiscovery.Entry>)
    @Volatile private var offer:Offer?=null
    private val code=context.packageManager.getPackageInfo(context.packageName,0).longVersionCode
    private fun send(state:String,vararg values:Pair<String,Any>){val j=JSONObject().put("state",state);for((k,v) in values)j.put(k,v);emit(j)}
    private fun read(base:String,name:String,limit:Int):ByteArray{
        val c=URL("$base/$code/$name").openConnection() as HttpsURLConnection
        c.connectTimeout=10000;c.readTimeout=15000;c.instanceFollowRedirects=false;c.useCaches=false
        try{
            if(c.responseCode==404)throw java.io.FileNotFoundException("暂无资源更新清单")
            require(c.responseCode==200){"资源服务 HTTP "+c.responseCode}
            val out=java.io.ByteArrayOutputStream()
            c.inputStream.use{input->val b=ByteArray(8192);while(true){val n=input.read(b);if(n<0)break;require(out.size()+n<=limit);out.write(b,0,n)}}
            return out.toByteArray()
        }finally{c.disconnect()}
    }
    fun check(){
        if(!busy.compareAndSet(false,true))return
        offer=null
        Thread{
            try{
                send("resourceChecking")
                context.assets.open("resource-signing-public.b64").close()
                var best:Offer?=null
                var last:Exception?=null
                for(base in ResourceSources.bases){
                    try{
                        val raw=read(base,"manifest.json",2000000);val sig=read(base,"manifest.sig",1024)
                        val (v,entries)=integrity.plan(raw,sig)
                        if(best==null||v>best.version)best=Offer(raw,sig,v,entries)
                    }catch(e:Exception){last=e}
                }
                val selected=best?:throw (last?:IllegalStateException("无可用资源线路"))
                val (raw,sig,v,entries)=selected
                if(!integrity.isNew(v))send("resourceCurrent")
                else {offer=Offer(raw,sig,v,entries);send("resourceOffer","version" to v,"size" to entries.sumOf{it.size},"count" to entries.size)}
            }catch(e:Exception){send("resourceError","message" to (e.message?:e.javaClass.simpleName))}
            finally{busy.set(false)}
        }.start()
    }
    fun dismiss(){if(!busy.get()){offer=null;send("resourceIdle")}}
    fun accept(){
        if(!busy.compareAndSet(false,true))return
        val o=offer
        if(o==null){busy.set(false);send("resourceIdle");return}
        offer=null
        Thread{
            try{
                val start=android.os.SystemClock.elapsedRealtime()
                send("resourceDownload","bytes" to 0,"size" to o.entries.sumOf{it.size},"speed" to 0,"path" to "")
                val files=downloader.stage(code,o.version,o.entries){n,total,path->
                    send("resourceDownload","bytes" to n,"size" to total,"path" to path,"speed" to (n/1000.0/maxOf(1L,android.os.SystemClock.elapsedRealtime()-start)))
                }
                send("resourceVerify")
                integrity.activate(o.raw,o.sig,o.entries.zip(files).associate{it.first.sha256 to it.second})
                send("resourceComplete","version" to o.version)
            }catch(e:Exception){send("resourceError","message" to (e.message?:e.javaClass.simpleName))}
            finally{busy.set(false)}
        }.start()
    }
}
