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
    private var pending: File? = null
    private var offer: JSONObject? = null
    private fun event(state:String, data:JSONObject=JSONObject()) { emit(data.put("state",state)) }
    fun dismiss() { if(offer!=null){offer=null;busy=false}; pending=null; event("idle") }
    fun accept() { val j=offer ?: return; offer=null; download(j.getString("url"),j.getString("sha256"),j.getLong("size"),j.getLong("versionCode")) }
    private fun ui(block: () -> Unit) = activity.runOnUiThread { if (!activity.isFinishing && !activity.isDestroyed) block() }
    private fun toast(s: String) = ui { Toast.makeText(activity,s,Toast.LENGTH_LONG).show() }
    private fun connection(url: String): java.net.HttpURLConnection {
        require(url.startsWith("https://"))
        return (URL(url).openConnection() as java.net.HttpURLConnection).apply { connectTimeout=15000; readTimeout=30000; instanceFollowRedirects=true }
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
        event("download",JSONObject().put("percent",0).put("size",size))
        executor.execute {
            val dir=File(activity.cacheDir,"updates").apply{mkdirs()}
            val file=File(dir,"AstralArchive.apk")
            try {
                val digest=MessageDigest.getInstance("SHA-256")
                val c=connection(url)
                var count=0L
                val started=SystemClock.elapsedRealtime()
                var lastUi=0L
                try { c.inputStream.use { input -> file.outputStream().use { out ->
                    val buffer=ByteArray(65536)
                    while(true){val n=input.read(buffer);if(n<0)break;count+=n;require(count<=size);out.write(buffer,0,n);digest.update(buffer,0,n);val p=(count*100/size).toInt();val now=SystemClock.elapsedRealtime();if(now-lastUi>=250 || count==size){lastUi=now;val speed=count*1000.0/maxOf(1L,now-started)/1000000.0;val bytes=count;ui{event("download",JSONObject().put("percent",p).put("bytes",bytes).put("size",size).put("speed",speed))}}}
                } } } finally { c.disconnect() }
                ui { event("verify") }
                require(count==size && digest.digest().joinToString(""){"%02x".format(it.toInt() and 255)}.equals(hash,true))
                val pm=activity.packageManager
                val flags=PackageManager.GET_SIGNING_CERTIFICATES
                val installed=pm.getPackageInfo(activity.packageName,flags)
                val apk=pm.getPackageArchiveInfo(file.absolutePath,flags) ?: error("APK")
                require(apk.packageName==activity.packageName && apk.longVersionCode==code && code>installed.longVersionCode)
                fun signatures(info:android.content.pm.PackageInfo)=info.signingInfo?.apkContentsSigners?.map{it.toCharsString()}?.toSet() ?: error("signature")
                require(signatures(apk)==signatures(installed))
                ui { busy=false;pending=file;event("install");install() }
            } catch(e:Exception){file.delete();ui{busy=false;event("error",JSONObject().put("manual",true).put("message","更新下载或安全校验失败，请重新检查更新"))}}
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
