package com.aiyer.astralarchive

import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.net.Uri
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.*
import android.provider.Settings
import android.widget.*
import org.json.JSONObject
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import androidx.core.content.FileProvider

class AstralUpdate(private val activity: Activity, private val emit: (JSONObject) -> Unit) {
    private val executor = Executors.newSingleThreadExecutor()
    private val base = "https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/latest/download/update.json"
    private val repo = "https://api.github.com/repos/caomei3323886539-dev/aiyer-character-editor"
    private fun readJson(url:String,network:Network?=null):JSONObject {
        val c=ResourceSources.openHttps(url,network,connectMs=6000,readMs=15000){conn->
            conn.setRequestProperty("User-Agent","AstralArchive-OTA")
            conn.setRequestProperty("Accept","application/json")
        }
        return try { if(c.responseCode!=200)throw java.io.IOException("HTTP "+c.responseCode); JSONObject(c.inputStream.bufferedReader().use{it.readText()}) } finally { c.disconnect() }
    }
    private fun validate(j:JSONObject):JSONObject {
        val v=j.getString("versionName")
        require(v.matches(Regex("[0-9]+\\.[0-9]+\\.[0-9]+")))
        require(j.getString("url")=="https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/download/android-v$v/AstralArchive.apk")
        require(j.getLong("versionCode")>0 && j.getLong("size") in 1..500000000 && j.getString("sha256").matches(Regex("[a-fA-F0-9]{64}")))
        return j
    }
    private fun readMetadata(mode:String):JSONObject {
        val vpn=cm.activeNetwork?.let{cm.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_VPN)}==true
        if(vpn && mode!="system")throw java.io.IOException("VPN已开启，请使用系统网络检测")
        val mobile=if(mode=="mobile" || mode=="dual")requestMobile() else null
        val metadataMirrors=ResourceSources.releaseMirrors(base)
        val pool=Executors.newFixedThreadPool(maxOf(8, metadataMirrors.size*2+2))
        val completion=java.util.concurrent.ExecutorCompletionService<JSONObject>(pool)
        val errors=java.util.concurrent.ConcurrentLinkedQueue<String>()
        val futures=mutableListOf<java.util.concurrent.Future<JSONObject>>()
        try{
            val routes:List<Network?> = if(mode=="system")listOf(null) else {
                fun routesNow()=cm.allNetworks.filter{n->
                    val c=cm.getNetworkCapabilities(n) ?: return@filter false
                    c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) && !c.hasTransport(NetworkCapabilities.TRANSPORT_VPN) &&
                    ((mode!="mobile" && c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) || (mode!="wifi" && c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)))
                }.distinctBy{label(it)}
                var available=routesNow()
                repeat(25){if(available.isEmpty() || (mode=="dual" && available.size<2)){Thread.sleep(200);available=routesNow()}}
                available
            }
            if(routes.isEmpty())throw java.io.IOException("没有可用的所选网络")
            for(n in routes){
                val probes=metadataMirrors.mapIndexed{index,url-> Triple(url,false,"Mirror$index") } + listOf(Triple(base,true,"API"))
                for((probeUrl,api,kind) in probes){
                futures.add(completion.submit(java.util.concurrent.Callable<JSONObject>{
                    val route=if(n==null)"系统网络" else label(n)
                    try{
                        if(n!=null && cm.activeNetwork?.let{cm.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_VPN)}==true)throw java.io.IOException("VPN状态变化")
                        val j=if(!api)readJson(probeUrl,n) else {
                            val release=readJson("$repo/releases/latest",n)
                            val tag=release.getString("tag_name")
                            require(tag.matches(Regex("android-v[0-9]+\\.[0-9]+\\.[0-9]+")))
                            readJson("https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/download/$tag/update.json",n)
                        }
                        validate(j).put("discoveryRoute",route)
                    }catch(e:Exception){
                        val reason=when(e){
                            is java.net.UnknownHostException->"DNS解析失败"
                            is java.net.SocketTimeoutException->"连接或读取超时"
                            is javax.net.ssl.SSLException->"TLS连接失败"
                            is java.net.ConnectException->"无法连接服务器"
                            else->e.message ?: e.javaClass.simpleName
                        }
                        errors.add(route+"/"+kind+"："+reason)
                        throw e
                    }
                }))
                }
            }
            val deadline=SystemClock.elapsedRealtime()+45000
            repeat(futures.size){
                val left=deadline-SystemClock.elapsedRealtime()
                if(left<=0)throw java.io.IOException("检测超时；"+errors.joinToString("；"))
                val f=completion.poll(left,java.util.concurrent.TimeUnit.MILLISECONDS) ?: throw java.io.IOException("检测超时；"+errors.joinToString("；"))
                try{return f.get()}catch(_:java.util.concurrent.ExecutionException){}
            }
            throw java.io.IOException(errors.joinToString("；"))
        }finally{
            futures.forEach{it.cancel(true)}
            pool.shutdownNow()
            if(mobile!=null)try{cm.unregisterNetworkCallback(mobile)}catch(_:Exception){}
        }
    }
    private var busy = false
    @Volatile private var cancelled = false
    @Volatile private var downloading = false
    @Volatile private var active: java.net.HttpURLConnection? = null
    private val parallelConnections=java.util.concurrent.ConcurrentHashMap.newKeySet<java.net.HttpURLConnection>()
    fun cancel() { if(downloading){cancelled=true;event("cancelling");Thread { active?.disconnect();parallelConnections.forEach{it.disconnect()} }.start()} }
    private var pending: File? = null
    private var offer: JSONObject? = null
    private var offerPassive=false
    private var passiveInFlight=false
    private var queuedManualMode:String?=null
    private fun continueManualCheck():Boolean {
        passiveInFlight=false
        val mode=queuedManualMode ?: return false
        queuedManualMode=null;busy=false
        check(true,mode)
        return true
    }
    private fun event(state:String, data:JSONObject=JSONObject()) { emit(data.put("state",state)) }
    fun dismiss() { if(offer!=null){offer=null;busy=false}; pending=null; event("idle") }
    fun discardPassiveOffer() { if(offerPassive && offer!=null){offer=null;busy=false} }
    fun accept(mode:String) { if(mode !in listOf("wifi","mobile","smart","dual","system"))return; val j=offer ?: return; offer=null; download(j.getString("url"),j.getString("sha256"),j.getLong("size"),j.getLong("versionCode"),mode) }
    private val cm get() = activity.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    private fun candidates(mode:String):List<Network> {
        val matched=(if(mode=="system") listOfNotNull(cm.activeNetwork) else cm.allNetworks.toList()).filter { n ->
            val c=cm.getNetworkCapabilities(n) ?: return@filter false
            c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            when(mode){
                "system" -> true
                "wifi" -> c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
                "mobile" -> c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
                else -> c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
            }
        }
        val validated=matched.filter { cm.getNetworkCapabilities(it)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)==true }
        return (if(validated.isNotEmpty()) validated else matched).sortedBy { if(cm.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)==true) 0 else 1 }
    }
    private fun label(n:Network):String = if(cm.getNetworkCapabilities(n)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)==true) "Wi-Fi" else "移动数据"
    private fun requestMobile():ConnectivityManager.NetworkCallback? {
        val cb=object:ConnectivityManager.NetworkCallback(){}
        return try { cm.requestNetwork(NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_CELLULAR).addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build(),cb);cb } catch(e:Exception){null}
    }
    private fun ui(block: () -> Unit) = activity.runOnUiThread { if (!activity.isFinishing && !activity.isDestroyed) block() }
    private fun toast(s: String) = ui { Toast.makeText(activity,s,Toast.LENGTH_LONG).show() }
    private fun connection(url: String, network:Network?=null, range:String?=null): java.net.HttpURLConnection {
        require(url.startsWith("https://"))
        return ResourceSources.openHttps(url, network, connectMs=6000, readMs=15000, followRedirects=true) { conn ->
            conn.setRequestProperty("Accept-Encoding","identity")
            if(range!=null) conn.setRequestProperty("Range", range)
        }
    }
    private fun downloadMirrors(officialUrl:String)=ResourceSources.releaseMirrors(officialUrl)
    fun check(manual: Boolean = false, mode:String="system", passive:Boolean=false) {
        if(mode !in listOf("system","wifi","mobile","dual"))return
        if(pending!=null)return
        if(busy){
            if(manual && passiveInFlight){queuedManualMode=mode;event("checking")}
            return
        }
        busy=true
        passiveInFlight=passive
        if(!passive)event("checking")
        executor.execute {
            try {
                val j=readMetadata(mode)
                val installedInfo=activity.packageManager.getPackageInfo(activity.packageName,0)
                val current=installedInfo.longVersionCode
                val code=j.getLong("versionCode")
                val metadata=JSONObject().put("code",code).put("version",j.getString("versionName"))
                    .put("notes",j.optString("notes","正式版本更新").take(4000))
                if(code<=current) { ui {
                    event("releaseMetadata",metadata)
                    if(continueManualCheck())return@ui
                    busy=false
                    if(!passive)event("current",JSONObject().put("manual",manual))
                }; return@execute }
                val version=j.getString("versionName")
                val url=j.getString("url")
                val hash=j.getString("sha256")
                val size=j.getLong("size")
                require(version.matches(Regex("[0-9]+\\.[0-9]+\\.[0-9]+")))
                require(url=="https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/download/android-v"+version+"/AstralArchive.apk")
                require(hash.matches(Regex("[a-fA-F0-9]{64}")) && size in 1..500000000)
                ui {
                    event("releaseMetadata",metadata)
                    if(continueManualCheck())return@ui
                    offer=j;offerPassive=passive
                    event(if(passive)"passiveOffer" else "offer",JSONObject().put("current",installedInfo.versionName)
                        .put("currentCode",current).put("code",code).put("version",version).put("size",size)
                        .put("notes",metadata.getString("notes")).put("route",j.optString("discoveryRoute")))
                }
            } catch(e: Exception) { ui { if(continueManualCheck())return@ui;busy=false; if(!passive)event("error",JSONObject().put("manual",manual).put("discovery",true).put("message","检查更新失败："+(e.message ?: "网络异常"))) } }
        }
    }
    private fun dualDownload(url:String,part:File,size:Long):Boolean {
        if(size<2 || part.length()==size) return false
        fun vpnActive()=cm.activeNetwork?.let{cm.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_VPN)}==true
        if(vpnActive())return false
        val chunk=2L*1024*1024
        val count=((size+chunk-1)/chunk).toInt()
        val dir=File(part.path+".chunks").apply{mkdirs()}
        fun piece(i:Int)=File(dir,i.toString())
        fun length(i:Int)=minOf(chunk,size-i*chunk)
        if(part.length()>0){
            part.inputStream().use{input->
                val buffer=ByteArray(65536)
                var remaining=part.length()
                for(i in 0 until count){
                    if(remaining<=0)break
                    val f=piece(i)
                    val take=minOf(length(i),remaining)
                    val keep=f.length()>=take && f.length()<=length(i)
                    val out=if(keep)null else f.outputStream()
                    try{
                        var left=take
                        while(left>0){
                            if(cancelled)throw java.io.InterruptedIOException()
                            val n=input.read(buffer,0,minOf(left,buffer.size.toLong()).toInt())
                            if(n<0)throw java.io.EOFException()
                            out?.write(buffer,0,n);left-=n
                        }
                    }finally{out?.close()}
                    remaining-=take
                }
            }
        }
        val queue=java.util.concurrent.ConcurrentLinkedQueue<Int>()
        var cached=0L
        for(i in 0 until count){
            val f=piece(i)
            if(f.length()>length(i))f.delete()
            cached+=f.length()
            if(f.length()!=length(i))queue.add(i)
        }
        val bytes=java.util.concurrent.atomic.AtomicLong(cached)
        val started=SystemClock.elapsedRealtime()
        val initial=cached
        val wifiBytes=java.util.concurrent.atomic.AtomicLong(0)
        val mobileBytes=java.util.concurrent.atomic.AtomicLong(0)
        val pool=Executors.newFixedThreadPool(2)
        fun worker(mode:String) {
            var failures=0
            while(!cancelled && !vpnActive() && failures<3){
                val n=candidates(mode).firstOrNull()
                if(n==null){failures++;Thread.sleep(500);continue}
                val i=queue.poll() ?: return
                val f=piece(i)
                var conn:java.net.HttpURLConnection?=null
                try{
                    val offset=f.length()
                    val from=i*chunk+offset
                    val to=i*chunk+length(i)-1
                    val mirrors=downloadMirrors(url)
                    var rangeError:Exception?=null
                    var ranged=false
                    for(mirror in mirrors){
                        try{
                            val c=connection(mirror,n,"bytes=$from-$to");conn=c;parallelConnections.add(c)
                            if(c.responseCode!=206 || c.getHeaderField("Content-Range")!="bytes $from-$to/$size")throw java.io.IOException("Range unsupported")
                            ranged=true
                            rangeError=null
                            break
                        }catch(e:Exception){
                            rangeError=e
                            conn?.let{parallelConnections.remove(it);it.disconnect()}
                            conn=null
                        }
                    }
                    if(!ranged)throw (rangeError?:java.io.IOException("Range unsupported"))
                    val c=conn ?: throw java.io.IOException("Range unsupported")
                    var last=0L
                    c.inputStream.use{input->java.io.FileOutputStream(f,true).use{out->
                        val buf=ByteArray(65536)
                        while(true){
                            if(cancelled || vpnActive())throw java.io.InterruptedIOException()
                            val now=SystemClock.elapsedRealtime()
                            if(now-last>=500 && n !in candidates(mode))throw java.io.IOException("Network lost")
                            val read=input.read(buf)
                            if(read<0)break
                            if(f.length()+read>length(i))throw java.io.IOException("Range overflow")
                            out.write(buf,0,read)
                            val total=bytes.addAndGet(read.toLong())
                            (if(mode=="wifi")wifiBytes else mobileBytes).addAndGet(read.toLong())
                            if(now-last>=500){last=now;ui{if(!cancelled)event("download",JSONObject().put("bytes",bytes.get()).put("size",size).put("percent",(bytes.get()*100/size).toInt()).put("speed",(total-initial)*1000.0/maxOf(1L,now-started)/1000000.0).put("network","Adaptive · "+label(n)).put("wifiBytes",wifiBytes.get()).put("mobileBytes",mobileBytes.get()).put("wifiSpeed",wifiBytes.get()*1000.0/maxOf(1L,now-started)/1000000.0).put("mobileSpeed",mobileBytes.get()*1000.0/maxOf(1L,now-started)/1000000.0))}}
                        }
                    }}
                    if(f.length()!=length(i))throw java.io.EOFException()
                    failures=0
                }catch(e:Exception){failures++;if(f.length()!=length(i))queue.add(i)}
                finally{conn?.let{parallelConnections.remove(it);it.disconnect()}}
            }
        }
        try{
            val a=pool.submit{worker("wifi")}
            val b=pool.submit{worker("mobile")}
            a.get();b.get()
            if(cancelled)return false
            // Preserve contiguous verified-length prefix for sequential fallback.
            part.outputStream().use{out->
                for(i in 0 until count){
                    val f=piece(i)
                    if(!f.exists())break
                    f.inputStream().use{it.copyTo(out)}
                    if(f.length()!=length(i))break
                }
            }
            if(part.length()==size){dir.deleteRecursively();return true}
            return false
        }finally{pool.shutdownNow()}
    }
    private fun download(url:String,hash:String,size:Long,code:Long,mode:String) {
        cancelled=false
        downloading=true
        event("connecting",JSONObject().put("size",size))
        executor.execute {
            val dir=File(activity.cacheDir,"updates").apply{mkdirs()}
            val file=File(dir,"AstralArchive-$code-${hash.lowercase()}.apk")
            val part=File(dir,"$code-${hash.lowercase()}.part")
            val mobile=if(mode!="wifi" && mode!="system") requestMobile() else null
            var previous:Network?=null
            try {
                if(part.length()>size) part.delete()
                dir.listFiles()?.filter{it.name!=part.name && it.name!=part.name+".chunks" && it.name!=file.name && (it.name.endsWith(".part") || it.name.endsWith(".part.chunks") || it.name.startsWith("AstralArchive") && it.name.endsWith(".apk"))}?.forEach{it.deleteRecursively()}
                if(file.length()==size && !part.exists())file.renameTo(part)
                require(dir.usableSpace >= size-part.length()+1048576L){"存储空间不足，请清理缓存后重试"}
                if(mode=="dual" && !dualDownload(url,part,size) && !cancelled) ui{event("retrying",JSONObject().put("attempt",1).put("bytes",part.length()).put("size",size))}
                var attempt=0
                val mirrors=downloadMirrors(url)
                var mirrorIndex=0
                val maxAttempts=maxOf(4, mirrors.size*2)
                while(part.length()<size) {
                    if(cancelled) throw java.io.InterruptedIOException("cancelled")
                    attempt++
                    val offset=part.length()
                    var networks=candidates(mode)
                    if(networks.isEmpty()){
                        ui { event("waitingNetwork",JSONObject().put("bytes",offset).put("size",size).put("mode",mode)) }
                        repeat(100){if(cancelled)throw java.io.InterruptedIOException("cancelled");if(networks.isEmpty()){Thread.sleep(200);networks=candidates(mode)}}
                    }
                    val network=networks.firstOrNull{it!=previous} ?: networks.firstOrNull()
                    if(network==null){if(attempt>=maxAttempts)throw java.io.IOException("没有可用网络");continue}
                    previous=network
                    val route=if(cm.activeNetwork?.let{cm.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_VPN)}==true) "VPN / 系统网络" else label(network)
                    ui { event("connecting",JSONObject().put("size",size).put("bytes",offset).put("attempt",attempt).put("network",route)) }
                    var conn:java.net.HttpURLConnection?=null
                    try {
                        val vpn=cm.activeNetwork?.let{cm.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_VPN)}==true
                        if(vpn && mode!="smart" && mode!="dual" && mode!="system") throw java.io.IOException("VPN开启时请使用智能模式，或关闭VPN后选择指定网络")
                        val target=mirrors[mirrorIndex % mirrors.size]
                        val c=connection(target,if(vpn || mode=="system") null else network, if(offset>0) "bytes=$offset-" else null)
                        conn=c;active=c
                        val response=c.responseCode
                        if(cancelled) throw java.io.InterruptedIOException("cancelled")
                        val append=response==206 && offset>0
                        if(append) {
                            val range=c.getHeaderField("Content-Range") ?: throw java.io.IOException("Missing Content-Range")
                            if(range!="bytes $offset-${size-1}/$size")throw java.io.IOException("Invalid Content-Range")
                        } else if(response!=200) throw java.io.IOException("HTTP $response")
                        var count=if(append) offset else 0L
                        val initial=count
                        val started=SystemClock.elapsedRealtime()
                        var lastUi=0L
                        var lastNetworkCheck=0L
                        var lastByteAt=started
                        c.inputStream.use { input -> java.io.FileOutputStream(part,append).use { out ->
                            val buffer=ByteArray(65536)
                            while(true) {
                                if(cancelled) throw java.io.InterruptedIOException("cancelled")
                                val tick=SystemClock.elapsedRealtime()
                                if(tick-lastNetworkCheck>=1000){lastNetworkCheck=tick;if(!vpn && network !in candidates(mode))throw java.io.IOException("网络已切换或不再符合流量策略")}
                                if(tick-lastByteAt>=15000) throw java.io.IOException("下载停滞")
                                val n=input.read(buffer)
                                if(n<0)break
                                if(count+n>size)throw java.io.IOException("APK exceeds expected size")
                                out.write(buffer,0,n);count+=n
                                lastByteAt=SystemClock.elapsedRealtime()
                                val now=lastByteAt
                                if(now-lastUi>=250 || count==size){
                                    lastUi=now
                                    val bytes=count
                                    val speed=(count-initial)*1000.0/maxOf(1L,now-started)/1000000.0
                                    ui { if(!cancelled) event("download",JSONObject().put("percent",(bytes*100/size).toInt()).put("bytes",bytes).put("size",size).put("speed",speed).put("network",route)) }
                                }
                            }
                        } }
                        if(part.length()!=size) throw java.io.EOFException("Incomplete APK")
                    } catch(e:Exception) {
                        if(cancelled)throw e
                        if(part.length()==size)break
                        if(attempt>=maxAttempts || e !is java.io.IOException) throw e
                        conn?.disconnect();active=null
                        mirrorIndex=(mirrorIndex+1)%mirrors.size
                        ui { event("retrying",JSONObject().put("attempt",attempt+1).put("bytes",part.length()).put("size",size)) }
                    } finally { active=null;conn?.disconnect() }
                }
                if(cancelled)throw java.io.InterruptedIOException("cancelled")
                ui { event("verify") }
                val digest=MessageDigest.getInstance("SHA-256")
                part.inputStream().use { input -> val buffer=ByteArray(65536);while(true){if(cancelled)throw java.io.InterruptedIOException("cancelled");val n=input.read(buffer);if(n<0)break;digest.update(buffer,0,n)} }
                if(part.length()!=size || !digest.digest().joinToString(""){"%02x".format(it.toInt() and 255)}.equals(hash,true)){part.delete();File(part.path+".chunks").deleteRecursively();error("SHA-256 mismatch")}
                File(part.path+".chunks").deleteRecursively()
                file.delete()
                require(part.renameTo(file))
                val pm=activity.packageManager
                val flags=PackageManager.GET_SIGNING_CERTIFICATES
                val installed=pm.getPackageInfo(activity.packageName,flags)
                val apk=pm.getPackageArchiveInfo(file.absolutePath,flags) ?: error("APK")
                require(apk.packageName==activity.packageName && apk.longVersionCode==code && code>installed.longVersionCode)
                fun signatures(info:android.content.pm.PackageInfo)=info.signingInfo?.apkContentsSigners?.map{it.toCharsString()}?.toSet()?.takeIf{it.isNotEmpty()} ?: error("signature")
                require(signatures(apk)==signatures(installed))
                ui { downloading=false;busy=false;if(cancelled){event("idle")}else{pending=file;event("install");install()} }
            } catch(e:Exception){file.delete();val retained=part.length();ui{downloading=false;busy=false;if(cancelled)event("idle") else event("error",JSONObject().put("manual",true).put("message","下载或校验失败："+(e.message ?: "连接异常")+(if(retained>0) "；已保留 ${retained/1024} KB 下载进度" else "；无可续传缓存")))}} finally { if(mobile!=null)try{cm.unregisterNetworkCallback(mobile)}catch(_:Exception){} }
        }
    }
    fun importApk(uri:Uri) {
        if(busy || downloading || pending!=null){android.widget.Toast.makeText(activity,"请先完成当前更新",android.widget.Toast.LENGTH_SHORT).show();return}
        busy=true
        cancelled=false
        event("verify")
        executor.execute {
            val file=File(activity.cacheDir,"updates/offline-import.apk")
            try {
                file.parentFile?.mkdirs()
                activity.contentResolver.openInputStream(uri).let { input ->
                    requireNotNull(input){"无法读取安装包"}
                    input.use { src -> file.outputStream().use { dst ->
                        val buffer=ByteArray(65536)
                        var total=0L
                        while(true){val n=src.read(buffer);if(n<0)break;total+=n;require(total<=500000000L){"安装包过大"};dst.write(buffer,0,n)}
                        require(total>0){"空安装包"}
                    } }
                }
                val pm=activity.packageManager
                val flags=PackageManager.GET_SIGNING_CERTIFICATES
                val installed=pm.getPackageInfo(activity.packageName,flags)
                val apk=pm.getPackageArchiveInfo(file.absolutePath,flags) ?: error("无效APK")
                require(apk.packageName==activity.packageName){"应用包名不一致"}
                require(apk.longVersionCode>installed.longVersionCode){"安装包不是更高版本"}
                fun signatures(info:android.content.pm.PackageInfo)=info.signingInfo?.apkContentsSigners?.map{it.toCharsString()}?.toSet()?.takeIf{it.isNotEmpty()} ?: error("签名缺失")
                require(signatures(apk)==signatures(installed)){"安装包签名不一致"}
                ui { busy=false;offer=null;pending=file;event("install");install() }
            }catch(e:Exception){file.delete();ui{busy=false;event("error",JSONObject().put("manual",true).put("message","离线安装包校验失败："+(e.message?:"无法读取")))}}
        }
    }
    fun shareApk() {
        if(busy || downloading || pending!=null){android.widget.Toast.makeText(activity,"请先完成当前更新",android.widget.Toast.LENGTH_SHORT).show();return}
        busy=true
        executor.execute {
            try {
                val info=activity.applicationInfo
                require(info.splitSourceDirs.isNullOrEmpty()){"当前客户端为拆分安装包，无法分享单一APK"}
                val dir=File(activity.cacheDir,"offline-share").apply{mkdirs()}
                val version=activity.packageManager.getPackageInfo(activity.packageName,0).versionName
                val file=File(dir,"AstralArchive-"+version+".apk")
                File(info.sourceDir).copyTo(file,overwrite=true)
                ui {
                    busy=false
                    try {
                        val uri=FileProvider.getUriForFile(activity,activity.packageName+".updates",file)
                        activity.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply{type="application/vnd.android.package-archive";putExtra(Intent.EXTRA_STREAM,uri);clipData=ClipData.newRawUri(file.name,uri);addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)},"分享星界档案安装包"))
                    }catch(e:Exception){android.widget.Toast.makeText(activity,"无法分享安装包",android.widget.Toast.LENGTH_LONG).show()}
                }
            }catch(e:Exception){ui{busy=false;android.widget.Toast.makeText(activity,e.message?:"提取安装包失败",android.widget.Toast.LENGTH_LONG).show()}}
        }
    }
    fun authorize() { if(pending!=null) try { activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+activity.packageName))) } catch(e:Exception) { pending=null;event("error",JSONObject().put("manual",true).put("message","无法打开安装授权设置")) } }
    fun resume() { if(pending!=null && activity.packageManager.canRequestPackageInstalls()) install() }
    private fun install() {
        val file=pending ?: return
        try {
            if(!activity.packageManager.canRequestPackageInstalls()){
                event("permission")
                return
            }
            pending=null
            event("idle")
            val uri=FileProvider.getUriForFile(activity,activity.packageName+".updates",file)
            activity.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive").apply{clipData=ClipData.newRawUri("AstralArchive.apk",uri);addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)})
        }catch(e:Exception){event("error",JSONObject().put("manual",true).put("message","无法打开系统安装器，请重新检查更新"))}
    }
}
