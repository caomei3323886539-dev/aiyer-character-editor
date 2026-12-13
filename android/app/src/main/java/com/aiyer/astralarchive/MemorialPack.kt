package com.aiyer.astralarchive

import android.content.Context
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.File
import java.io.InputStream
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean

import javax.net.ssl.HttpsURLConnection

internal class MemorialPack(private val context:Context) {
    private val dir=File(context.noBackupFilesDir,"memorial/CHR-900001/v3")
    private val v2=File(context.noBackupFilesDir,"memorial/CHR-900001/v2/NightLamp.aml")
    private val legacy=File(context.noBackupFilesDir,"memorial/CHR-900001/v1/NightLamp.aml")
    private val file=File(dir,"NightLamp.aml")
    private val source="https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/16e62ed3356ff97c83d33ae6fbc21357668a7525/resource-updates/memorial/CHR-900001/v3/NightLamp.aml"
    private val spec=Pair(202118L,"84c79df5847bd324473f701fb7a32d0b4a1571f0e94c8dadd6604b1bef6f9840")
    companion object {private val locked=AtomicBoolean()}
    @Volatile private var active=false
    @Volatile var status="检查记忆大厅…"
        private set
    private fun transfer(input:InputStream,target:File?=null){
        val hash=MessageDigest.getInstance("SHA-256")
        val buffer=ByteArray(65536)
        var bytes=0L
        target?.outputStream()?.buffered().use { out ->
            while(true){
                val n=input.read(buffer)
                if(n<0)break
                bytes+=n
                if(target!=null)status="正在接收场景 · ${bytes*100/spec.first}%"
                check(bytes<=spec.first)
                hash.update(buffer,0,n)
                out?.write(buffer,0,n)
            }
        }
        check(bytes==spec.first && hash.digest().joinToString(""){"%02x".format(it)}==spec.second)
    }
    fun scan(){
        if(!file.exists() && v2.length()==715432L)runCatching{
            val bg=org.json.JSONObject(v2.readText()).getString("bg")
            val data="""{"id":"CHR-900001","version":3,"bg":"$bg"}"""
            dir.mkdirs()
            val temp=File(dir,"migration")
            try{
                data.byteInputStream().use{transfer(it,temp)}
                check(temp.renameTo(file))
            }finally{temp.delete()}
        }
        active=runCatching {file.inputStream().use{transfer(it)}}.isSuccess
        if(active)v2.delete()
        status=if(active)"已安装 · 夜航灯下" else "可下载 · 0.20 MB"
    }
    fun serve(path:String?):WebResourceResponse? {
        if(path!="assets/memorial/CHR-900001/v3/NightLamp.aml" || !active)return null
        return runCatching {WebResourceResponse("application/json","UTF-8",file.inputStream()).apply{
            responseHeaders=mapOf("Cache-Control" to "no-store")
        }}.getOrNull()
    }
    fun start(uri:Uri?=null,clear:Boolean=false){
        if(!locked.compareAndSet(false,true))return
        status="正在准备…"
        Thread {
            val stage=File(dir,"temp")
            try{
                if(clear){
                    check(dir.deleteRecursively())
                    v2.delete();legacy.delete()
                    active=false
                    status="已清理 · 0.20 MB"
                    return@Thread
                }
                check(dir.isDirectory || dir.mkdirs())
                if(uri!=null){
                    status="校验场景文件…"
                    requireNotNull(context.contentResolver.openInputStream(uri)).use{transfer(it,stage)}
                }else{
                    status="下载夜航灯下…"
                    val conn=URL(source).openConnection() as HttpsURLConnection
                    try{
                        conn.connectTimeout=12000
                        conn.readTimeout=30000
                        conn.instanceFollowRedirects=false
                        check(conn.responseCode==200)
                        conn.inputStream.use{transfer(it,stage)}
                    }finally{conn.disconnect()}
                }
                check(stage.renameTo(file))
                active=true
                v2.delete();legacy.delete()
                status="已安装 · 夜航灯下"
            }catch(e:Exception){
                status=when {
                    clear -> "清理失败"
                    uri!=null -> "导入失败，请选择纯插画 V3 AML 文件"
                    e is java.net.SocketTimeoutException -> "下载超时，请重试或导入 AML"
                    e is java.net.UnknownHostException -> "无法连接资源站，请切换网络或导入 AML"
                    e is IllegalStateException -> "资源响应或校验异常，请重新下载或导入 AML"
                    else -> "下载失败，请检查网络和剩余空间，或导入 AML"
                }
            }finally{stage.delete();locked.set(false)}
        }.start()
    }
}
