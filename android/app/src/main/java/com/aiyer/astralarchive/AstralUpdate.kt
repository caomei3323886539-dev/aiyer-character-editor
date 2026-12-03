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
    private fun readJson(url:String):JSONObject {
        val c=connection(url).apply { connectTimeout=6000; readTimeout=8000; useCaches=false; setRequestProperty("User-Agent","AstralArchive-OTA"); setRequestProperty("Accept","application/json") }
        return try { if(c.responseCode!=200)throw java.io.IOException("HTTP "+c.responseCode); JSONObject(c.inputStream.bufferedReader().use{it.readText()}) } finally { c.disconnect() }
    }
    private fun validate(j:JSONObject):JSONObject {
        val v=j.getString("versionName")
        require(v.matches(Regex("[0-9]+\\.[0-9]+\\.[0-9]+")))
        require(j.getString("url")=="https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/download/android-v$v/AstralArchive.apk")
        require(j.getLong("versionCode")>0 && j.getLong("size") in 1..500000000 && j.getString("sha256").matches(Regex("[a-fA-F0-9]{64}")))
        return j
    }
    private fun readMetadata():JSONObject {
        val errors=mutableListOf<String>()
        try { return validate(readJson(base)) } catch(e:Exception){errors.add("Release:"+e.javaClass.simpleName)}
        try {
            val release=readJson("$repo/releases/latest")
            val tag=release.getString("tag_name")
            require(tag.matches(Regex("android-v[0-9]+\\.[0-9]+\\.[0-9]+")))
            return validate(readJson("https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/download/$tag/update.json"))
        }catch(e:Exception){errors.add("API:"+e.javaClass.simpleName)}
        throw java.io.IOException(errors.joinToString("；"))
    }
    private var busy = false
    @Volatile private var cancelled = false
    @Volatile private var downloading = false
    @Volatile private var active: java.net.HttpURLConnection? = null
    private val parallelConnections=java.util.concurrent.ConcurrentHashMap.newKeySet<java.net.HttpURLConnection>()
    fun cancel() { if(downloading){cancelled=true;event("cancelling");Thread { active?.disconnect();parallelConnections.forEach{it.disconnect()} }.start()} }
    private var pending: File? = null
    private var offer: JSONObject? = null
    private fun event(state:String, data:JSONObject=JSONObject()) { emit(data.put("state",state)) }
    fun dismiss() { if(offer!=null){offer=null;busy=false}; pending=null; event("idle") }
    fun accept(mode:String) { if(mode !in listOf("wifi","mobile","smart","dual"))return; val j=offer ?: return; offer=null; download(j.getString("url"),j.getString("sha256"),j.getLong("size"),j.getLong("versionCode"),mode) }
    private val cm get() = activity.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    private fun candidates(mode:String):List<Network> = cm.allNetworks.filter { n ->
        val c=cm.getNetworkCapabilities(n) ?: return@filter false
        c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
        c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) &&
        when(mode){
            "wifi" -> c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
            "mobile" -> c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
            else -> c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
        }
    }.sortedBy { if(cm.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)==true) 0 else 1 }
    private fun label(n:Network):String = if(cm.getNetworkCapabilities(n)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)==true) "Wi-Fi" else "移动数据"
    private fun requestMobile():ConnectivityManager.NetworkCallback? {
        val cb=object:ConnectivityManager.NetworkCallback(){}
        return try { cm.requestNetwork(NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_CELLULAR).addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build(),cb);cb } catch(e:Exception){null}
    }
    private fun ui(block: () -> Unit) = activity.runOnUiThread { if (!activity.isFinishing && !activity.isDestroyed) block() }
    private fun toast(s: String) = ui { Toast.makeText(activity,s,Toast.LENGTH_LONG).show() }
    private fun connection(url: String, network:Network?=null): java.net.HttpURLConnection {
        require(url.startsWith("https://"))
        return ((network?.openConnection(URL(url)) ?: URL(url).openConnection()) as java.net.HttpURLConnection).apply { connectTimeout=10000; readTimeout=15000; instanceFollowRedirects=true }
    }
    fun check(manual: Boolean = false) {
        if (busy) return
        busy=true
        event("checking")
        executor.execute {
            try {
                val j=readMetadata()
                val installedInfo=activity.packageManager.getPackageInfo(activity.packageName,0)
                val current=installedInfo.longVersionCode
                val code=j.getLong("versionCode")
                if(code<=current) { ui { busy=false; event("current",JSONObject().put("manual",manual)) }; return@execute }
                val version=j.getString("versionName")
                val url=j.getString("url")
                val hash=j.getString("sha256")
                val size=j.getLong("size")
                require(version.matches(Regex("[0-9]+\\.[0-9]+\\.[0-9]+")))
                require(url=="https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/download/android-v"+version+"/AstralArchive.apk")
                require(hash.matches(Regex("[a-fA-F0-9]{64}")) && size in 1..500000000)
                ui {
                    offer=j
                    event("offer",JSONObject().put("current",installedInfo.versionName).put("version",version).put("size",size).put("notes",j.optString("notes","正式版本更新")))
                }
            } catch(e: Exception) { ui { busy=false; event("error",JSONObject().put("manual",manual).put("message","检查更新失败："+(e.message ?: "网络异常"))) } }
        }
    }
    private fun dualDownload(url:String,part:File,size:Long):Boolean {
        if(part.length()!=0L || size<2) return false
        if(cm.activeNetwork?.let{cm.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_VPN)}==true)return false
        var wifi=candidates("wifi").firstOrNull()
        var cell=candidates("mobile").firstOrNull()
        repeat(30){if(cancelled)return false;if(wifi==null || cell==null){Thread.sleep(200);wifi=candidates("wifi").firstOrNull();cell=candidates("mobile").firstOrNull()}}
        val w=wifi ?: return false
        val m=cell ?: return false
        val pool=Executors.newFixedThreadPool(2)
        val failed=java.util.concurrent.atomic.AtomicBoolean(false)
        val bytes=java.util.concurrent.atomic.AtomicLong(0)
        val started=SystemClock.elapsedRealtime()
        val files=listOf(File(part.path+".wifi"),File(part.path+".cell"))
        val split=size/2
        fun segment(n:Network,mode:String,start:Long,end:Long,file:File):Boolean {
            var conn:java.net.HttpURLConnection?=null
            try {
                val c=connection(url,n);conn=c;parallelConnections.add(c)
                c.setRequestProperty("Accept-Encoding","identity")
                c.setRequestProperty("Range","bytes=$start-$end")
                if(c.responseCode!=206 || c.getHeaderField("Content-Range")!="bytes $start-$end/$size")throw java.io.IOException("Range unsupported")
                var count=0L
                var last=0L
                c.inputStream.use{input->file.outputStream().use{out->
                    val buf=ByteArray(65536)
                    while(true){
                        if(cancelled || failed.get())throw java.io.InterruptedIOException()
                        val now=SystemClock.elapsedRealtime()
                        if(now-last>=500 && n !in candidates(mode))throw java.io.IOException("Network lost")
                        val read=input.read(buf)
                        if(read<0)break
                        if(count+read>end-start+1)throw java.io.IOException("Range overflow")
                        out.write(buf,0,read);count+=read
                        val total=bytes.addAndGet(read.toLong())
                        if(now-last>=500){last=now;ui{if(!cancelled && !failed.get())event("download",JSONObject().put("bytes",total).put("size",size).put("percent",(total*100/size).toInt()).put("speed",total*1000.0/maxOf(1L,now-started)/1000000.0).put("network","Wi-Fi + 移动数据"))}}
                    }
                }}
                if(count!=end-start+1)throw java.io.EOFException()
                return true
            }catch(e:Exception){failed.set(true);return false}finally{conn?.let{parallelConnections.remove(it);it.disconnect()}}
        }
        try {
            val a=pool.submit<Boolean>{segment(w,"wifi",0,split-1,files[0])}
            val b=pool.submit<Boolean>{segment(m,"mobile",split,size-1,files[1])}
            val okA=a.get()
            val okB=b.get()
            if(!okA || !okB || cancelled)return false
            part.outputStream().use{out->files.forEach{f->f.inputStream().use{it.copyTo(out)}}}
            return part.length()==size
        }finally{pool.shutdownNow();files.forEach{it.delete()}}
    }
    private fun download(url:String,hash:String,size:Long,code:Long,mode:String) {
        cancelled=false
        downloading=true
        event("connecting",JSONObject().put("size",size))
        executor.execute {
            val dir=File(activity.cacheDir,"updates").apply{mkdirs()}
            val file=File(dir,"AstralArchive.apk")
            val part=File(dir,"$code-${hash.lowercase()}.part")
            val mobile=if(mode!="wifi") requestMobile() else null
            var previous:Network?=null
            try {
                if(part.length()>size) part.delete()
                if(mode=="dual" && !dualDownload(url,part,size) && !cancelled) ui{event("retrying",JSONObject().put("attempt",1).put("bytes",part.length()).put("size",size))}
                var attempt=0
                while(part.length()<size) {
                    if(cancelled) throw java.io.InterruptedIOException("cancelled")
                    attempt++
                    val offset=part.length()
                    var networks=candidates(mode)
                    if(networks.isEmpty()){
                        ui { event("waitingNetwork",JSONObject().put("bytes",offset).put("size",size).put("mode",mode)) }
                        repeat(50){if(cancelled)throw java.io.InterruptedIOException("cancelled");if(networks.isEmpty()){Thread.sleep(200);networks=candidates(mode)}}
                    }
                    val network=networks.firstOrNull{it!=previous} ?: networks.firstOrNull()
                    if(network==null){if(attempt>=4)throw java.io.IOException("没有符合所选策略的可用网络");continue}
                    previous=network
                    val route=if(cm.activeNetwork?.let{cm.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_VPN)}==true) "VPN / 系统网络" else label(network)
                    ui { event("connecting",JSONObject().put("size",size).put("bytes",offset).put("attempt",attempt).put("network",route)) }
                    var conn:java.net.HttpURLConnection?=null
                    try {
                        val vpn=cm.activeNetwork?.let{cm.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_VPN)}==true
                        if(vpn && mode!="smart" && mode!="dual") throw java.io.IOException("VPN开启时请使用智能模式，或关闭VPN后选择指定网络")
                        val c=connection(url,if(vpn) null else network)
                        conn=c;active=c
                        c.setRequestProperty("Accept-Encoding","identity")
                        if(offset>0) c.setRequestProperty("Range","bytes=$offset-")
                        val response=c.responseCode
                        if(cancelled) throw java.io.InterruptedIOException("cancelled")
                        val append=response==206 && offset>0
                        if(append) {
                            val range=c.getHeaderField("Content-Range") ?: error("Missing Content-Range")
                            require(range.matches(Regex("bytes $offset-[0-9]+/$size")))
                        } else if(response!=200) throw java.io.IOException("HTTP $response")
                        var count=if(append) offset else 0L
                        val initial=count
                        val started=SystemClock.elapsedRealtime()
                        var lastUi=0L
                        var lastNetworkCheck=0L
                        c.inputStream.use { input -> java.io.FileOutputStream(part,append).use { out ->
                            val buffer=ByteArray(65536)
                            while(true) {
                                if(cancelled) throw java.io.InterruptedIOException("cancelled")
                                val tick=SystemClock.elapsedRealtime()
                                if(tick-lastNetworkCheck>=1000){lastNetworkCheck=tick;if(!vpn && network !in candidates(mode))throw java.io.IOException("网络已切换或不再符合流量策略")}
                                val n=input.read(buffer)
                                if(n<0)break
                                require(count+n<=size)
                                out.write(buffer,0,n);count+=n
                                val now=SystemClock.elapsedRealtime()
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
                        if(cancelled || attempt>=3 || e !is java.io.IOException) throw e
                        ui { event("retrying",JSONObject().put("attempt",attempt+1).put("bytes",part.length()).put("size",size)) }
                        repeat(attempt*10){if(cancelled)throw java.io.InterruptedIOException("cancelled");Thread.sleep(100)}
                    } finally { active=null;conn?.disconnect() }
                }
                if(cancelled)throw java.io.InterruptedIOException("cancelled")
                ui { event("verify") }
                val digest=MessageDigest.getInstance("SHA-256")
                part.inputStream().use { input -> val buffer=ByteArray(65536);while(true){if(cancelled)throw java.io.InterruptedIOException("cancelled");val n=input.read(buffer);if(n<0)break;digest.update(buffer,0,n)} }
                if(part.length()!=size || !digest.digest().joinToString(""){"%02x".format(it.toInt() and 255)}.equals(hash,true)){part.delete();error("SHA-256 mismatch")}
                file.delete()
                require(part.renameTo(file))
                val pm=activity.packageManager
                val flags=PackageManager.GET_SIGNING_CERTIFICATES
                val installed=pm.getPackageInfo(activity.packageName,flags)
                val apk=pm.getPackageArchiveInfo(file.absolutePath,flags) ?: error("APK")
                require(apk.packageName==activity.packageName && apk.longVersionCode==code && code>installed.longVersionCode)
                fun signatures(info:android.content.pm.PackageInfo)=info.signingInfo?.apkContentsSigners?.map{it.toCharsString()}?.toSet() ?: error("signature")
                require(signatures(apk)==signatures(installed))
                ui { downloading=false;busy=false;if(cancelled){event("idle")}else{pending=file;event("install");install()} }
            } catch(e:Exception){file.delete();ui{downloading=false;busy=false;if(cancelled)event("idle") else event("error",JSONObject().put("manual",true).put("message","下载或校验失败，已保留可续传进度："+(e.message ?: "连接异常")))}} finally { if(mobile!=null)try{cm.unregisterNetworkCallback(mobile)}catch(_:Exception){} }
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
            activity.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
        }catch(e:Exception){event("error",JSONObject().put("manual",true).put("message","无法打开系统安装器，请重新检查更新"))}
    }
}
