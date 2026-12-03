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

class AstralUpdate(private val activity: Activity) {
    private val executor = Executors.newSingleThreadExecutor()
    private val base = "https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/latest/download/update.json"
    private var busy = false
    private var pending: File? = null
    private fun ui(block: () -> Unit) = activity.runOnUiThread { if (!activity.isFinishing && !activity.isDestroyed) block() }
    private fun toast(s: String) = ui { Toast.makeText(activity,s,Toast.LENGTH_LONG).show() }
    private fun connection(url: String): java.net.HttpURLConnection {
        require(url.startsWith("https://"))
        return (URL(url).openConnection() as java.net.HttpURLConnection).apply { connectTimeout=15000; readTimeout=30000; instanceFollowRedirects=true }
    }
    fun check(manual: Boolean = false) {
        if (busy) return
        busy=true
        executor.execute {
            try {
                val c=connection(base)
                val j=try { JSONObject(c.inputStream.bufferedReader().use { it.readText() }) } finally { c.disconnect() }
                val current=activity.packageManager.getPackageInfo(activity.packageName,0).longVersionCode
                val code=j.getLong("versionCode")
                if(code<=current) { ui { busy=false; if(manual) toast("当前已是最新版本") }; return@execute }
                val version=j.getString("versionName")
                val url=j.getString("url")
                val hash=j.getString("sha256")
                val size=j.getLong("size")
                require(version.matches(Regex("[0-9]+\\.[0-9]+\\.[0-9]+")))
                require(url=="https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/download/android-v"+version+"/AstralArchive.apk")
                require(hash.matches(Regex("[a-fA-F0-9]{64}")) && size in 1..500000000)
                ui {
                    AlertDialog.Builder(activity, android.R.style.Theme_Material_Light_Dialog_Alert)
                        .setTitle("ASTRAL UPDATE · 发现新版本")
                        .setMessage("v"+version+"  ·  "+String.format("%.1f",size/1000000.0)+" MB\n\n"+j.optString("notes","正式版本更新"))
                        .setNegativeButton("稍后更新"){_,_->busy=false}
                        .setPositiveButton("立即更新"){_,_->download(url,hash,size,code)}
                        .setOnCancelListener{busy=false}.show()
                }
            } catch(e: Exception) { ui { busy=false; if(manual) toast("检查更新失败，请稍后重试") } }
        }
    }
    private fun download(url:String,hash:String,size:Long,code:Long) {
        val progress=ProgressDialog(activity,android.R.style.Theme_Material_Light_Dialog_Alert).apply {
            setTitle("正在下载星界档案"); setProgressStyle(ProgressDialog.STYLE_HORIZONTAL); max=100; setCancelable(false); show()
        }
        executor.execute {
            val dir=File(activity.cacheDir,"updates").apply{mkdirs()}
            val file=File(dir,"AstralArchive.apk")
            try {
                val digest=MessageDigest.getInstance("SHA-256")
                val c=connection(url)
                var count=0L
                try { c.inputStream.use { input -> file.outputStream().use { out ->
                    val buffer=ByteArray(65536)
                    while(true){val n=input.read(buffer);if(n<0)break;count+=n;require(count<=size);out.write(buffer,0,n);digest.update(buffer,0,n);val p=(count*100/size).toInt();ui{progress.progress=p}}
                } } } finally { c.disconnect() }
                require(count==size && digest.digest().joinToString(""){"%02x".format(it.toInt() and 255)}.equals(hash,true))
                val pm=activity.packageManager
                val flags=PackageManager.GET_SIGNING_CERTIFICATES
                val installed=pm.getPackageInfo(activity.packageName,flags)
                val apk=pm.getPackageArchiveInfo(file.absolutePath,flags) ?: error("APK")
                require(apk.packageName==activity.packageName && apk.longVersionCode==code && code>installed.longVersionCode)
                fun signatures(info:android.content.pm.PackageInfo)=info.signingInfo?.apkContentsSigners?.map{it.toCharsString()}?.toSet() ?: error("signature")
                require(signatures(apk)==signatures(installed))
                ui { progress.dismiss();busy=false;pending=file;install() }
            } catch(e:Exception){file.delete();ui{progress.dismiss();busy=false;toast("更新下载或安全校验失败，请重新检查更新")}}
        }
    }
    fun resume() { if(pending!=null && activity.packageManager.canRequestPackageInstalls()) install() }
    private fun install() {
        val file=pending ?: return
        try {
            if(!activity.packageManager.canRequestPackageInstalls()){
                AlertDialog.Builder(activity).setTitle("允许安装更新").setMessage("请允许星界档案安装未知来源应用，返回后继续安装。").setNegativeButton("取消"){_,_->pending=null}.setPositiveButton("前往授权"){_,_->activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+activity.packageName)))}.show()
                return
            }
            pending=null
            val uri=FileProvider.getUriForFile(activity,activity.packageName+".updates",file)
            activity.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
        }catch(e:Exception){toast("无法打开系统安装器，请重新检查更新")}
    }
}
