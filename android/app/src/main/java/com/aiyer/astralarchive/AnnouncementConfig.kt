package com.aiyer.astralarchive

import android.content.Context
import android.util.AtomicFile
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import java.security.KeyFactory
import java.security.Signature
import java.security.spec.X509EncodedKeySpec

internal class AnnouncementConfig(private val context:Context) {
    private val cache=AtomicFile(File(context.filesDir,"astral-announcements.json"))
    private val versionFloor=context.getSharedPreferences("astral-announcement-version",Context.MODE_PRIVATE)
    private fun floor()=versionFloor.getInt("highest",0)
    private fun remember(version:Int){
        if(version>floor())check(versionFloor.edit().putInt("highest",version).commit())
    }
    private val busy=java.util.concurrent.atomic.AtomicBoolean(false)
    private val limits=mapOf("id" to 64,"category" to 16,"date" to 10,"title" to 120,"summary" to 300,"content" to 4000)
    private fun verify(raw:ByteArray,sig:ByteArray):JSONObject {
        require(raw.size in 1..262144 && sig.size in 1..1024)
        val key=Base64.decode(context.assets.open("resource-signing-public.b64").use{it.readBytes()},Base64.DEFAULT)
        val publicKey=KeyFactory.getInstance("RSA").generatePublic(X509EncodedKeySpec(key))
        require(Signature.getInstance("SHA256withRSA").run{initVerify(publicKey);update(raw);verify(sig)})
        val j=JSONObject(String(raw,Charsets.UTF_8))
        require(j.keys().asSequence().toSet()==setOf("schema","configVersion","notices"))
        require(j.get("schema")==1)
        val version=j.get("configVersion")
        require(version is Int && version>0)
        val a=j.getJSONArray("notices")
        require(a.length()<=100)
        val seen=mutableSetOf<String>()
        for(i in 0 until a.length()){
            val n=a.getJSONObject(i)
            require(n.keys().asSequence().toSet()==limits.keys)
            for((k,max) in limits){
                val v=n.get(k)
                require(v is String && v.isNotBlank() && v.codePointCount(0,v.length)<=max)
            }
            val id=n.getString("id")
            require(id.matches(Regex("[A-Za-z0-9_-]+")) && seen.add(id))
            require(n.getString("category") in setOf("更新公告","开发动态","问题通知"))
            val date=n.getString("date")
            require(date.matches(Regex("[0-9]{4}\\.[0-9]{2}\\.[0-9]{2}")))
            java.time.LocalDate.parse(date,java.time.format.DateTimeFormatter.ofPattern("uuuu.MM.dd").withResolverStyle(java.time.format.ResolverStyle.STRICT))
        }
        return j
    }
    @Synchronized fun cached():JSONObject?=try{
        val envelope=JSONObject(String(cache.readFully(),Charsets.UTF_8))
        verify(Base64.decode(envelope.getString("raw"),Base64.DEFAULT),Base64.decode(envelope.getString("sig"),Base64.DEFAULT)).also{require(it.getInt("configVersion")>=floor());remember(it.getInt("configVersion"))}
    }catch(e:Exception){null}
    @Synchronized private fun store(raw:ByteArray,sig:ByteArray):JSONObject {
        val j=verify(raw,sig)
        val old=cached()
        if(old!=null && old.getInt("configVersion")>=j.getInt("configVersion"))return old
        require(j.getInt("configVersion")>=floor())
        remember(j.getInt("configVersion"))
        val envelope=JSONObject().put("raw",Base64.encodeToString(raw,Base64.NO_WRAP)).put("sig",Base64.encodeToString(sig,Base64.NO_WRAP))
        val out=cache.startWrite()
        try{out.write(envelope.toString().toByteArray(Charsets.UTF_8));cache.finishWrite(out)}
        catch(e:Exception){cache.failWrite(out);throw e}
        return j
    }
    private fun read(base:String,name:String,limit:Int):ByteArray {
        val c=URL("$base/$name").openConnection() as HttpsURLConnection
        c.connectTimeout=8000;c.readTimeout=8000;c.instanceFollowRedirects=false;c.useCaches=false
        try{
            require(c.responseCode==200)
            val out=java.io.ByteArrayOutputStream()
            c.inputStream.use{input->val b=ByteArray(8192);while(true){val n=input.read(b);if(n<0)break;require(out.size()+n<=limit);out.write(b,0,n)}}
            return out.toByteArray()
        }finally{c.disconnect()}
    }
    private data class Candidate(val raw:ByteArray,val sig:ByteArray,val version:Int)
    fun refresh(status:(String)->Unit={},deliver:(JSONObject?)->Unit){
        if(!busy.compareAndSet(false,true)){status("checking");return}
        status("checking")
        Thread{
            try{
                deliver(cached())
                val bases=ResourceSources.bases.map{it.removeSuffix("/resource-updates")+"/config-updates"}
                val pool=java.util.concurrent.Executors.newFixedThreadPool(bases.size)
                val completion=java.util.concurrent.ExecutorCompletionService<Candidate>(pool)
                val futures=bases.map{base->completion.submit(java.util.concurrent.Callable{
                    val raw=read(base,"notices.json",262144)
                    val sig=read(base,"notices.sig",1024)
                    Candidate(raw,sig,verify(raw,sig).getInt("configVersion"))
                })}
                var best:Candidate?=null
                try{
                    val deadline=android.os.SystemClock.elapsedRealtime()+20000L
                    repeat(futures.size){
                        val remaining=deadline-android.os.SystemClock.elapsedRealtime()
                        if(remaining>0){
                            val done=completion.poll(remaining,java.util.concurrent.TimeUnit.MILLISECONDS)
                            if(done!=null)try{val candidate=done.get();if(candidate.version>(best?.version?:0))best=candidate}catch(e:Exception){ }
                        }
                    }
                }finally{futures.forEach{it.cancel(true)};pool.shutdownNow()}
                if(best!=null){deliver(store(best!!.raw,best!!.sig));status("verified")}else status(if(cached()!=null)"cached" else "offline")
            }catch(e:Exception){android.util.Log.w("AstralConfig","Announcement refresh failed",e);status(if(cached()!=null)"cached" else "offline")}
            finally{busy.set(false)}
        }.start()
    }
}
