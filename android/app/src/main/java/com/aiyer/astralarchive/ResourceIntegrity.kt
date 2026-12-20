package com.aiyer.astralarchive

import android.content.Context
import android.util.AtomicFile
import android.util.Base64
import java.io.File
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.spec.X509EncodedKeySpec
import org.json.JSONObject

class ResourceIntegrity private constructor(private val context:Context,private val testTrust:java.security.PublicKey?,private val overrideCode:Long?) {
    constructor(context:Context):this(context,null,null)
    companion object {
        internal fun isolatedTest(context:Context,key:java.security.PublicKey,code:Long):ResourceIntegrity {
            require((context.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0)
            return ResourceIntegrity(context,key,code)
        }
    }
    private val code=overrideCode?:context.packageManager.getPackageInfo(context.packageName,0).longVersionCode
    private val mediaRoot=File(context.filesDir,"astral-media")
    private val root=File(mediaRoot,code.toString())
    private val pointer=AtomicFile(File(root,"active.json"))
    private val audioPointer=AtomicFile(File(root,"audio-active.json"))
    private val sha=Regex("[0-9a-f]{64}")
    private fun valid(path:String)=ResourcePolicy.valid(path,code)
    private fun verify(raw:ByteArray,sig:ByteArray):JSONObject {
        require(raw.size in 1..2_000_000&&sig.size in 1..1024)
        // Trust anchor must be embedded in the signed APK, never downloaded.
        val key=Base64.decode(context.assets.open("resource-signing-public.b64").use{it.readBytes()},Base64.DEFAULT)
        val publicKey=testTrust?:KeyFactory.getInstance("RSA").generatePublic(X509EncodedKeySpec(key))
        require(Signature.getInstance("SHA256withRSA").run{initVerify(publicKey);update(raw);verify(sig)}){"资源清单签名无效"}
        val j=JSONObject(String(raw,Charsets.UTF_8))
        require(j.getInt("schema")==1&&j.getLong("clientVersionCode")==code&&j.getLong("resourceVersion")>0)
        return j
    }
    private fun entries(j:JSONObject):Map<String,ResourceDiscovery.Entry>{
        val a=j.getJSONArray("files");require(a.length() in 1..10000)
        val out=linkedMapOf<String,ResourceDiscovery.Entry>()
        for(i in 0 until a.length()){
            val f=a.getJSONObject(i);val p=f.getString("path");val n=f.getLong("size");val h=f.getString("sha256")
            require(valid(p)&&n in 1..100_000_000&&sha.matches(h)&&!out.containsKey(p))
            out[p]=ResourceDiscovery.Entry(p,n,h)
        }
        require(out.values.sumOf{it.size}<=250_000_000)
        ResourceGroups.validateIndex(out,code)
        ResourceModules.validate(j,out.values,code)
        return out
    }
    fun signedModules(raw:ByteArray,sig:ByteArray):JSONObject {
        val j=verify(raw,sig);entries(j)
        return j.optJSONObject("modules")?:JSONObject()
    }
    private fun readAudioPointer():JSONObject?=try{JSONObject(String(audioPointer.readFully(),Charsets.UTF_8))}catch(e:Exception){null}
    private fun writeAudioPointer(j:JSONObject){
        require(root.isDirectory||root.mkdirs())
        val stream=audioPointer.startWrite()
        try{stream.write(j.toString().toByteArray(Charsets.UTF_8));audioPointer.finishWrite(stream)}catch(e:Exception){audioPointer.failWrite(stream);throw e}
    }
    private fun audioEntries(j:JSONObject)=entries(j).filterKeys{ResourceAudio.isAudio(it)}
    private fun audioVersion(j:JSONObject)=j.getJSONObject("modules").getJSONObject("audio").getLong("version")
    private fun generation(v:Long,audio:Boolean=false):JSONObject{
        val dir=File(root,(if(audio)"a" else "v")+v)
        val j=verify(File(dir,"manifest.json").readBytes(),File(dir,"manifest.sig").readBytes())
        require(j.getLong("resourceVersion")==v);entries(j);return j
    }
    private fun globalAudioVersion():Long {
        val v=readPointer()?.optLong("active",0)?:0L
        return if(v>0&&code>=ResourcePolicy.MIN_ENGINE_CODE)audioVersion(generation(v)) else 0L
    }
    private fun audioFloor():Long=maxOf(readAudioPointer()?.optLong("highest",0)?:0L,globalAudioVersion())
    fun audioIsNew(raw:ByteArray,sig:ByteArray):Boolean {
        if(code<ResourcePolicy.MIN_ENGINE_CODE)return false
        val j=verify(raw,sig);entries(j)
        return audioVersion(j)>audioFloor()
    }
    fun audioPlan(raw:ByteArray,sig:ByteArray):List<ResourceDiscovery.Entry>{
        if(!audioIsNew(raw,sig))return emptyList()
        val j=verify(raw,sig);val local=ResourceDiscovery(context).local();val candidates=cacheIndex()
        return ResourceGroups.uniqueDownloads(audioEntries(j).values.filter{local[it.path]!=it&&reusable(it,candidates)==null})
    }
    @Synchronized fun savedIndex():JSONObject {
        val v=readPointer()?.optLong("active",0)?:0L
        val j=if(v>0)generation(v) else JSONObject()
        val modules=j.optJSONObject("modules")?:JSONObject()
        val av=readAudioPointer()?.optLong("active",0)?:0L
        if(av>0&&code>=ResourcePolicy.MIN_ENGINE_CODE){val aj=generation(av,true);if(audioVersion(aj)>globalAudioVersion())modules.put("audio",aj.getJSONObject("modules").getJSONObject("audio"))}
        return JSONObject().put("version",v).put("audioRelease",av).put("modules",modules)
    }
    fun plan(raw:ByteArray,sig:ByteArray):Pair<Long,List<ResourceDiscovery.Entry>> {
        val j=verify(raw,sig);val v=j.getLong("resourceVersion")
        val all=entries(j)
        if(v<=(readPointer()?.optLong("highest",0)?:0))return v to emptyList()
        val local=ResourceDiscovery(context).local()
        val candidates=cacheIndex()
        return v to ResourceGroups.uniqueDownloads(all.values.filter{local[it.path]!=it && reusable(it,candidates)==null})
    }
    // Only reuse bytes authorized by the current client's verified manifest.
    // Never inherit an older client's active pointer or manifest.
    private fun cacheDirectories():List<File> {
        val active=readPointer()?.optLong("active",0)?:0
        val prior=mediaRoot.listFiles()?.filter{it.isDirectory && (it.name.toLongOrNull()?:0L) in 1L until code && it.canonicalFile.parentFile==mediaRoot.canonicalFile}
            ?.sortedByDescending{it.name.toLongOrNull()} ?: emptyList()
        val ap=readAudioPointer()
        val audioDirs=listOf(ap?.optLong("active",0)?:0L,ap?.optLong("previous",0)?:0L).filter{it>0}.distinct().map{File(root,"a$it")}
        return listOf(File(root,"v$active")) + audioDirs + prior.flatMap{client->
            client.listFiles()?.filter{it.isDirectory && it.name.matches(Regex("[va][1-9][0-9]*")) && it.canonicalFile.parentFile==client.canonicalFile}
                ?.sortedByDescending{it.name.drop(1).toLongOrNull()} ?: emptyList()
        }
    }
    private fun cacheIndex():Map<String,List<File>> {
        val index=linkedMapOf<String,MutableList<File>>()
        for(dir in cacheDirectories()) {
            for(f in dir.listFiles() ?: emptyArray<File>()) {
                if(sha.matches(f.name) && f.isFile && f.canonicalFile.parentFile==dir.canonicalFile)
                    index.getOrPut(f.name){mutableListOf()}.add(f)
            }
        }
        return index
    }
    private fun reusable(e:ResourceDiscovery.Entry,index:Map<String,List<File>>):File? =
        index[e.sha256]?.firstOrNull{f->try{matches(f,e)}catch(ex:Exception){false}}
    // Activated digest objects are immutable. Link only verified historical objects;
    // staged download files may be modified by the downloader and must be copied.
    private fun materialize(source:File,dest:File,e:ResourceDiscovery.Entry,allowLink:Boolean){
        if(allowLink){
            try{android.system.Os.link(source.absolutePath,dest.absolutePath)}
            catch(ex:android.system.ErrnoException){/* Filesystem may not support hard links. */}
        }
        if(!dest.exists()){
            source.inputStream().use{input->java.io.FileOutputStream(dest).use{output->input.copyTo(output);output.fd.sync()}}
        }
        require(matches(dest,e)){"资源校验失败"}
    }
    fun isNew(version:Long)=version>(readPointer()?.optLong("highest",0)?:0)
    private fun matches(file:File,e:ResourceDiscovery.Entry):Boolean {
        if(!file.isFile||file.length()!=e.size)return false
        val md=MessageDigest.getInstance("SHA-256")
        file.inputStream().use{input->val b=ByteArray(65536);while(true){val n=input.read(b);if(n<0)break;md.update(b,0,n)}}
        return md.digest().joinToString(""){"%02x".format(it.toInt() and 255)}==e.sha256
    }
    private fun readPointer():JSONObject?=try{JSONObject(String(pointer.readFully(),Charsets.UTF_8))}catch(e:Exception){null}
    private fun writePointer(j:JSONObject){
        require(root.isDirectory||root.mkdirs())
        val stream=pointer.startWrite()
        try{stream.write(j.toString().toByteArray(Charsets.UTF_8));pointer.finishWrite(stream)}catch(e:Exception){pointer.failWrite(stream);throw e}
    }
    // Worker thread only. Staged objects are addressed by digest, never by remote path.
    @Synchronized fun activate(raw:ByteArray,sig:ByteArray,staged:Map<String,File>){
        val j=verify(raw,sig);val version=j.getLong("resourceVersion")
        val old=readPointer()
        require(version>(old?.optLong("highest",0)?:0)){"拒绝旧资源版本"}
        val manifest=entries(j)
        val local=ResourceDiscovery(context).local()
        val changed=manifest.filter{(p,e)->local[p]!=e}
        val candidates=cacheIndex()
        val dir=File(root,"v$version")
        require(!dir.exists()||dir.deleteRecursively());require(dir.mkdirs())
        try{
            for((_,e) in changed){
                val source=staged[e.sha256]?:reusable(e,candidates)?:throw IllegalStateException("资源缓存已失效，请重新检查更新")
                require(matches(source,e)){"资源校验失败"}
                val dest=File(dir,e.sha256)
                if(!dest.exists())materialize(source,dest,e,staged[e.sha256]==null)
            }
            ResourceGroups.validatePayload(manifest,code){p->if(p in changed)File(dir,manifest.getValue(p).sha256).inputStream() else context.assets.open(OfficialArtAlias.packagedPath(p)?:p)}
            java.io.FileOutputStream(File(dir,"manifest.json")).use{it.write(raw);it.fd.sync()}
            java.io.FileOutputStream(File(dir,"manifest.sig")).use{it.write(sig);it.fd.sync()}
            writePointer(JSONObject().put("active",version).put("previous",old?.optLong("active",0)?:0).put("highest",version))
        }catch(e:Exception){dir.deleteRecursively();throw e}
    }
    // Audio-only activation uses a complete, independently verified audio subset of the signed manifest.
    @Synchronized fun activateAudio(raw:ByteArray,sig:ByteArray,staged:Map<String,File>){
        require(code>=ResourcePolicy.MIN_ENGINE_CODE)
        val j=verify(raw,sig);val version=j.getLong("resourceVersion");val module=audioVersion(j)
        require(module>audioFloor()){ "拒绝旧音频版本" }
        val manifest=audioEntries(j);val local=ResourceDiscovery(context).local();val candidates=cacheIndex()
        val old=readAudioPointer();val dir=File(root,"a$version")
        require(!dir.exists()||dir.deleteRecursively());require(dir.mkdirs())
        try{
            for((p,e) in manifest)if(local[p]!=e){
                val source=staged[e.sha256]?:reusable(e,candidates)?:throw IllegalStateException("音频缓存已失效")
                require(matches(source,e));val dest=File(dir,e.sha256)
                if(!dest.exists())materialize(source,dest,e,staged[e.sha256]==null)
            }
            java.io.FileOutputStream(File(dir,"manifest.json")).use{it.write(raw);it.fd.sync()}
            java.io.FileOutputStream(File(dir,"manifest.sig")).use{it.write(sig);it.fd.sync()}
            writeAudioPointer(JSONObject().put("active",version).put("previous",old?.optLong("active",0)?:0L).put("highest",module))
        }catch(e:Exception){dir.deleteRecursively();throw e}
    }
    private fun verifiedAudio(v:Long):Map<String,File>{
        val j=generation(v,true);val local=ResourceDiscovery(context).local();val dir=File(root,"a$v")
        val out=linkedMapOf<String,File>()
        for((p,e) in audioEntries(j))if(local[p]!=e){val f=File(dir,e.sha256);require(matches(f,e));out[p]=f}
        return out
    }
    private fun overlayAudio(base:Map<String,File>):Map<String,File>{
        if(code<ResourcePolicy.MIN_ENGINE_CODE)return base
        val old=readAudioPointer()?:return base
        val global=try{globalAudioVersion()}catch(e:Exception){0L}
        val active=old.optLong("active",0);val previous=old.optLong("previous",0)
        for(v in listOf(active,previous).filter{it>0}.distinct()){
            try{
                val aj=generation(v,true)
                if(audioVersion(aj)<=global)return base
                val audio=verifiedAudio(v)
                if(v!=active)writeAudioPointer(JSONObject().put("active",v).put("previous",0).put("highest",old.optLong("highest",0)))
                return base.filterKeys{!ResourceAudio.isAudio(it)}+audio
            }catch(e:Exception){android.util.Log.w("AstralResource","Audio generation invalid",e)}
        }
        try{writeAudioPointer(JSONObject().put("active",0).put("previous",0).put("highest",old.optLong("highest",0)))}catch(e:Exception){android.util.Log.w("AstralResource","Audio recovery pointer failed",e)}
        return base
    }
    // Validate a complete generation before exposing any of its objects.
    private fun verifiedSnapshot(v:Long):Map<String,File>{
        if(v<=0)return emptyMap()
        val dir=File(root,"v$v")
        val j=verify(File(dir,"manifest.json").readBytes(),File(dir,"manifest.sig").readBytes())
        require(j.getLong("resourceVersion")==v)
        val local=ResourceDiscovery(context).local()
        val out=linkedMapOf<String,File>()
        val manifest=entries(j)
        for((p,e) in manifest)if(local[p]!=e){val f=File(dir,e.sha256);require(matches(f,e));out[p]=f}
        ResourceGroups.validatePayload(manifest,code){p->out[p]?.inputStream()?:context.assets.open(OfficialArtAlias.packagedPath(p)?:p)}
        return out
    }
    @Synchronized fun snapshot():Map<String,File>{
        val old=readPointer()?:return overlayAudio(emptyMap())
        val active=old.optLong("active",0)
        try{return overlayAudio(verifiedSnapshot(active))}catch(e:Exception){
            android.util.Log.w("AstralResource","Active resource generation invalid",e)
        }
        val previous=old.optLong("previous",0)
        val recovered=try{verifiedSnapshot(previous)}catch(e:Exception){null}
        val fallback=if(recovered!=null)previous else 0L
        try{writePointer(JSONObject().put("active",fallback).put("previous",0).put("highest",maxOf(old.optLong("highest",0),active,previous)))}catch(e:Exception){
            android.util.Log.w("AstralResource","Recovery pointer write failed",e)
        }
        return overlayAudio(recovered?:emptyMap())
    }
    @Synchronized fun rollback(){
        val old=readPointer()?:return
        writePointer(JSONObject().put("active",old.optLong("previous",0)).put("previous",0).put("highest",old.optLong("highest",0)))
    }
}
