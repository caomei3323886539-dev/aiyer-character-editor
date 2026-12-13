package com.aiyer.astralarchive

import android.content.Context
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.File
import java.io.InputStream
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.ZipInputStream
import javax.net.ssl.HttpsURLConnection

internal class PortraitPack(private val context:Context) {
    private val dir=File(context.noBackupFilesDir,"official-portraits/slaytia-v1")
    private val board="slaytia.png"
    private val full="portrait.png"
    private val specs=mapOf(
        board to Pair(885357L,"90ceda6d4ef552d5a3e7bbbad3afde994f5aeba832699e58ebb100a2483b12e9"),
        full to Pair(2254582L,"913421b7f6854193502189125a90e5625e82dec369e764dc8a94806e9379111a")
    )
    private val sources=mapOf(
        board to "https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/8b40ff40f17d90d629acdd023bf43e657cfa6289/assets/lobby-suntrack/slaytia.png",
        full to "https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/0b575c6b8bd8cadca7cbeabdc208fc4ed1792018/resource-updates/portraits/slaytia/v1/portrait.png"
    )
    companion object {private val locked=AtomicBoolean()}
    @Volatile private var active=emptySet<String>()
    @Volatile var status="正在检查立绘…"
        private set
    private fun transfer(name:String, input:InputStream, target:File?=null){
        val spec=specs.getValue(name)
        val hash=MessageDigest.getInstance("SHA-256")
        val buffer=ByteArray(65536)
        var bytes=0L
        target?.outputStream()?.buffered().use { out ->
            while(true){
                val n=input.read(buffer)
                if(n<0)break
                bytes+=n
                check(bytes<=spec.first)
                hash.update(buffer,0,n)
                out?.write(buffer,0,n)
            }
        }
        check(bytes==spec.first && hash.digest().joinToString(""){"%02x".format(it)}==spec.second)
    }
    fun scan(){
        active=specs.keys.filter { name ->
            runCatching { File(dir,name).inputStream().use{transfer(name,it)} }.isSuccess
        }.toSet()
        status=when {
            active.size==2 -> "高清看板与全身立绘已安装 · 3.14 MB"
            board in active -> "高清看板已安装 · 可补全全身立绘"
            full in active -> "全身立绘已安装 · 看板使用内置版"
            else -> "内置看板 · 高清立绘包 3.14 MB"
        }
    }
    fun serve(path:String?):WebResourceResponse? {
        val name=when(path){
            "assets/lobby-suntrack/slaytia.png" -> board
            "assets/official-art/slaytia-v1/portrait.png" -> full
            else -> return null
        }
        if(name !in active)return null
        val file=File(dir,name)
        if(file.length()!=specs.getValue(name).first)return null
        return runCatching { WebResourceResponse("image/png",null,file.inputStream()).apply{
            responseHeaders=mapOf("Cache-Control" to "no-store")
        } }.getOrNull()
    }
    fun start(uri:Uri?=null,clear:Boolean=false){
        if(!locked.compareAndSet(false,true))return
        status="正在准备立绘…"
        Thread {
            val stage=File(dir,"staging")
            try{
                if(clear){
                    active=emptySet()
                    check(dir.deleteRecursively())
                    status="已清理 · 重启后恢复内置看板"
                    return@Thread
                }
                check(stage.deleteRecursively() && stage.mkdirs())
                val names=mutableSetOf<String>()
                if(uri!=null){
                    ZipInputStream(requireNotNull(context.contentResolver.openInputStream(uri)).buffered()).use { zip ->
                        while(true){
                            val entry=zip.nextEntry?:break
                            val name=entry.name
                            check(name in specs && names.add(name) && !entry.isDirectory)
                            status="校验立绘 ${names.size}/2"
                            transfer(name,zip,File(stage,name))
                        }
                    }
                    check(names==specs.keys)
                }else{
                    for((name,url) in sources){
                        status="下载高清立绘 ${names.size+1}/2"
                        val connection=URL(url).openConnection() as HttpsURLConnection
                        try{
                            connection.connectTimeout=12000
                            connection.readTimeout=20000
                            connection.instanceFollowRedirects=false
                            check(connection.responseCode==200)
                            connection.inputStream.use { transfer(name,it,File(stage,name)) }
                            names.add(name)
                        } finally {connection.disconnect()}
                    }
                }
                for(name in names)check(File(stage,name).renameTo(File(dir,name)))
                scan()
                status+=" · 重启生效"
            }catch(e:Exception){
                status=when{
                    clear -> "清理失败，请重试"
                    uri!=null -> "导入失败，请检查立绘包和剩余空间"
                    else -> "下载未完成，请重试或导入立绘 ZIP"
                }
            }finally{
                runCatching {stage.deleteRecursively()}
                locked.set(false)
            }
        }.start()
    }
}
