package com.aiyer.astralarchive

import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.net.Uri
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
    private var busy = false
    @Volatile private var cancelled = false
    @Volatile private var downloading = false
    @Volatile private var active: java.net.HttpURLConnection? = null
    fun cancel() { if(downloading){cancelled=true;event("cancelling");Thread { active?.disconnect() }.start()} }
    private var pending: File? = null
    private var offer: JSONObject? = null
    private fun event(state:String, data:JSONObject=JSONObject()) { emit(data.put("state",state)) }
    fun dismiss() { if(offer!=null){offer=null;busy=false}; pending=null; event("idle") }
    fun accept() { val j=offer ?: return; offer=null; download(j.getString("url"),j.getString("sha256"),j.getLong("size"),j.getLong("versionCode")) }
    private fun ui(block: () -> Unit) = activity.runOnUiThread { if (!activity.isFinishing && !activity.isDestroyed) block() }
    private fun toast(s: String) = ui { Toast.makeText(activity,s,Toast.LENGTH_LONG).show() }
    private fun connection(url: String): java.net.HttpURLConnection {
        require(url.startsWith("https://"))
        return (URL(url).openConnection() as java.net.HttpURLConnection).apply { connectTimeout=10000; readTimeout=15000; instanceFollowRedirects=true }
    }
    fun check(manual: Boolean = false) {
        if (busy) return
        busy=true
        event("checking")
        executor.execute {
            try {
                val c=connection(base)
                val j=try { JSONObject(c.inputStream.bufferedReader().use { it.readText() }) } finally { c.disconnect() }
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
            } catch(e: Exception) { ui { busy=false; event("error",JSONObject().put("manual",manual).put("message","检查更新失败，请稍后重试")) } }
        }
    }
    private fun download(url:String,hash:String,size:Long,code:Long) {
        cancelled=false
        downloading=true
        event("connecting",JSONObject().put("size",size))
        executor.execute {
            val dir=File(activity.cacheDir,"updates").apply{mkdirs()}
            val file=File(dir,"AstralArchive.apk")
            val part=File(dir,"$code-${hash.lowercase()}.part")
            try {
                if(part.length()>size) part.delete()
                var attempt=0
                while(part.length()<size) {
                    if(cancelled) throw java.io.InterruptedIOException("cancelled")
                    attempt++
                    val offset=part.length()
                    ui { event("connecting",JSONObject().put("size",size).put("bytes",offset).put("attempt",attempt)) }
                    val c=connection(url)
                    active=c
                    try {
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
                        c.inputStream.use { input -> java.io.FileOutputStream(part,append).use { out ->
                            val buffer=ByteArray(65536)
                            while(true) {
                                if(cancelled) throw java.io.InterruptedIOException("cancelled")
                                val n=input.read(buffer)
                                if(n<0)break
                                require(count+n<=size)
                                out.write(buffer,0,n);count+=n
                                val now=SystemClock.elapsedRealtime()
                                if(now-lastUi>=250 || count==size){
                                    lastUi=now
                                    val bytes=count
                                    val speed=(count-initial)*1000.0/maxOf(1L,now-started)/1000000.0
                                    ui { if(!cancelled) event("download",JSONObject().put("percent",(bytes*100/size).toInt()).put("bytes",bytes).put("size",size).put("speed",speed)) }
                                }
                            }
                        } }
                        if(part.length()!=size) throw java.io.EOFException("Incomplete APK")
                    } catch(e:Exception) {
                        if(cancelled || attempt>=3 || e !is java.io.IOException) throw e
                        ui { event("retrying",JSONObject().put("attempt",attempt+1).put("bytes",part.length()).put("size",size)) }
                        repeat(attempt*10){if(cancelled)throw java.io.InterruptedIOException("cancelled");Thread.sleep(100)}
                    } finally { active=null;c.disconnect() }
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
            } catch(e:Exception){file.delete();ui{downloading=false;busy=false;if(cancelled)event("idle") else event("error",JSONObject().put("manual",true).put("message","下载或校验失败，已保留可续传进度："+(e.message ?: "连接异常")))}}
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
