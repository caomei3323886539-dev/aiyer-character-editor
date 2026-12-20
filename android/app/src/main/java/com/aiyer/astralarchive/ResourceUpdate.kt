package com.aiyer.astralarchive

import android.content.Context
import org.json.JSONObject

class ResourceUpdate(private val context:Context,private val emit:(JSONObject)->Unit){
    private val integrity=ResourceIntegrity(context)
    private val downloader=ResourceDownloader(context)
    private val busy=java.util.concurrent.atomic.AtomicBoolean(false)
    private data class Offer(val raw:ByteArray,val sig:ByteArray,val version:Long,val entries:List<ResourceDiscovery.Entry>,val passive:Boolean=false)
    @Volatile private var offer:Offer?=null
    private val code=context.packageManager.getPackageInfo(context.packageName,0).longVersionCode
    private fun send(state:String,vararg values:Pair<String,Any>){val j=JSONObject().put("state",state);for((k,v) in values)j.put(k,v);emit(j)}
    private fun category(path:String):String {
        if(code>=ResourcePolicy.MIN_ENGINE_CODE&&!path.startsWith("assets/audio/"))return ResourceModules.category(path)
        val name=path.substringAfterLast('/').lowercase(java.util.Locale.ROOT)
        return when {
            !path.startsWith("assets/audio/") -> "image"
            path.startsWith("assets/audio/sfx/") -> "sfx"
            name=="everblue.mp3" -> "titleBgm"
            name=="little_by_little.mp3" -> "lobbyBgm"
            else -> "otherAudio"
        }
    }
    private fun categories(entries:List<ResourceDiscovery.Entry>):org.json.JSONArray {
        val result=org.json.JSONArray()
        for((kind,group) in entries.groupBy{category(it.path)}){
            result.put(JSONObject().put("kind",kind).put("count",group.size).put("size",group.sumOf{it.size}))
        }
        return result
    }
    private fun read(base:String,name:String,limit:Int):ByteArray{
        val c=ResourceSources.openHttps("$base/$code/$name",null)
        try{
            if(c.responseCode==404)throw ManifestNotFoundException()
            require(c.responseCode==200){"资源服务 HTTP "+c.responseCode}
            val out=java.io.ByteArrayOutputStream()
            c.inputStream.use{input->val b=ByteArray(8192);while(true){val n=input.read(b);if(n<0)break;require(out.size()+n<=limit);out.write(b,0,n)}}
            return out.toByteArray()
        }finally{c.disconnect()}
    }
    private fun rootCause(error:Throwable):Throwable{
        var current=error
        while(current.cause!=null && current.cause!==current && (current is java.util.concurrent.ExecutionException || current is java.lang.reflect.InvocationTargetException || current is RuntimeException && current.cause!=null)){
            current=current.cause!!
        }
        return current
    }
    private fun isNotFound(error:Throwable):Boolean{
        val cause=rootCause(error)
        return cause is ManifestNotFoundException || cause is java.io.FileNotFoundException || (cause.message?.contains("HTTP 404")==true)
    }
    private var passiveChecking=false
    @Volatile private var queuedManualCheck=false
    @Synchronized private fun finishCheck(){
        passiveChecking=false
        busy.set(false)
        if(queuedManualCheck){queuedManualCheck=false;check()}
    }
    @Synchronized fun check(passive:Boolean=false){
        if(passive && offer!=null)return
        if(!busy.compareAndSet(false,true)){
            if(!passive && passiveChecking){queuedManualCheck=true;send("resourceChecking")}
            return
        }
        passiveChecking=passive
        offer=null
        Thread{
            try{
                if(!passive)send("resourceChecking")
                context.assets.open("resource-signing-public.b64").close()
                var best:Offer?=null
                var last:Exception?=null
                var notFoundCount=0
                var networkErrors=0
                val pool=java.util.concurrent.Executors.newFixedThreadPool(ResourceSources.bases.size)
                val completion=java.util.concurrent.ExecutorCompletionService<Offer>(pool)
                val futures=ResourceSources.bases.map{base->
                    completion.submit(java.util.concurrent.Callable{
                        val raw=read(base,"manifest.json",2000000)
                        val sig=read(base,"manifest.sig",1024)
                        val (v,entries)=integrity.plan(raw,sig)
                        Offer(raw,sig,v,entries)
                    })
                }
                try{
                    val deadline=android.os.SystemClock.elapsedRealtime()+22000L
                    repeat(futures.size){
                        val remaining=deadline-android.os.SystemClock.elapsedRealtime()
                        if(remaining>0){
                            val done=completion.poll(remaining,java.util.concurrent.TimeUnit.MILLISECONDS)
                            if(done!=null)try{
                                val candidate=done.get()
                                if(candidate.version>(best?.version?:-1L))best=candidate
                            }catch(e:Exception){
                                val cause=rootCause(e) as? Exception ?: e
                                last=cause
                                if(isNotFound(cause))notFoundCount++ else networkErrors++
                            }
                        }else networkErrors++
                    }
                }finally{futures.forEach{it.cancel(true)};pool.shutdownNow()}
                when(resolveCheckOutcome(best,notFoundCount,networkErrors)){
                    ResourceCheckDecision.NO_MANIFEST -> {
                        if(!passive)send("resourceCurrent","noManifest" to true)
                        return@Thread
                    }
                    ResourceCheckDecision.NETWORK_ERROR -> throw (last?:IllegalStateException("无可用资源线路"))
                    ResourceCheckDecision.USE_MANIFEST -> {}
                }
                val selected=best?:throw (last?:IllegalStateException("无可用资源线路"))
                val (raw,sig,v,entries)=selected
                val modules=integrity.signedModules(raw,sig)
                send("resourceMetadata","version" to v,"modules" to modules)
                if(passive && queuedManualCheck)return@Thread
                if(!integrity.isNew(v)){if(!passive)send("resourceCurrent")}
                else if(entries.isEmpty()&&!passive){
                    // No resource payload is required. Activation revalidates all reused bytes.
                    send("resourceVerify")
                    integrity.activate(raw,sig,emptyMap())
                    send("resourceComplete","version" to v,"reusedOnly" to true)
                }
                else {val audio=integrity.audioPlan(raw,sig);offer=Offer(raw,sig,v,entries,passive);send(if(passive)"passiveResourceOffer" else "resourceOffer","version" to v,"size" to entries.sumOf{it.size},"count" to entries.size,"categories" to categories(entries),"modules" to modules,"audioBytes" to audio.sumOf{it.size},"audioCount" to audio.size,"audioAvailable" to integrity.audioIsNew(raw,sig))}
            }catch(e:Exception){if(!passive)send("resourceError","message" to (e.message?:e.javaClass.simpleName))}
            finally{finishCheck()}
        }.start()
    }
    fun cancel(){downloader.cancel()}
    fun dismiss(){if(!busy.get()){offer=null;send("resourceIdle")}}
    @Synchronized fun discardPassiveOffer(){if(offer?.passive==true)offer=null}
    fun accept(audioOnly:Boolean=false){
        if(!busy.compareAndSet(false,true))return
        val o=offer
        if(o==null){busy.set(false);send("resourceIdle");return}
        offer=null
        Thread{
            try{
                val selected=if(audioOnly)integrity.audioPlan(o.raw,o.sig) else integrity.plan(o.raw,o.sig).second
                if(audioOnly)require(integrity.audioIsNew(o.raw,o.sig)){"音频已是最新版本"}
                val start=android.os.SystemClock.elapsedRealtime()
                var lastTime=start;var lastBytes=0L;var speed=0.0
                send("resourceDownload","bytes" to 0,"size" to selected.sumOf{it.size},"speed" to 0,"path" to "")
                val files=downloader.stage(code,o.version,selected){n,total,path->
                    val now=android.os.SystemClock.elapsedRealtime()
                    if(now-lastTime>=250){speed=if(n>=lastBytes)(n-lastBytes)/1000.0/maxOf(1L,now-lastTime) else 0.0;lastTime=now;lastBytes=n}
                    send("resourceDownload","bytes" to n,"size" to total,"path" to path,"category" to category(path),"speed" to speed)
                }
                send("resourceVerify")
                val staged=selected.zip(files).associate{it.first.sha256 to it.second}
                if(audioOnly){integrity.activateAudio(o.raw,o.sig,staged);send("resourceAudioComplete","version" to o.version,"modules" to integrity.savedIndex().getJSONObject("modules"))}
                else{integrity.activate(o.raw,o.sig,staged);send("resourceComplete","version" to o.version)}
            }catch(e:Exception){send("resourceError","message" to (e.message?:e.javaClass.simpleName))}
            finally{busy.set(false)}
        }.start()
    }
}
