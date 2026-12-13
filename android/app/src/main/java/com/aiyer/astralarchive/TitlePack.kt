package com.aiyer.astralarchive

import android.content.Context
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.*
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.ZipInputStream
import javax.net.ssl.HttpsURLConnection

internal class TitlePack(private val ctx: Context, private val music:Boolean=false) {
    private val dir = File(ctx.noBackupFilesDir, if(music) "music-original-v1" else "title-hd-v1")
    private val marker = File(dir,"complete")
    private val expected = if(music) mapOf(
        "Everblue.mp3" to Pair(3221114L,"fccadf1ecde22bb7f032c05d883664f54685751f994b37ac4b891edf6ebd645e"),
        "Little_by_Little.mp3" to Pair(3236732L,"a20362a8ad7910353894d253b248b851d7a2533a57faafd1fc41060f316293e3")
    ) else mapOf(
        "title-alankidum.png" to Pair(2480762L,"209d1a302e1366cb702be70efc4dc56ec298bb832c167053ec86f4acdb44dbd7"),
        "title-god-valley.png" to Pair(2171025L,"868bf3fb774e704ff0bb8b0c44d8d46e411def6587f917c80f7c915bbceef79e"),
        "title-grut.png" to Pair(2626013L,"b78eff25d1dc0ed7f8246f62b820530589b7f57614ce09c062424be2d001226f"),
        "title-ithea.png" to Pair(2496764L,"23f362038599c1ccac0fe04f040c340668b04a9d9f487654db8bb37fb5af19ad"),
        "title-kroste.png" to Pair(2424601L,"48ed1bec6cada62f86ecfe64f0d6b1f20006ca154ba9d38c9f9b7627202065fa"),
        "title-sadel.png" to Pair(2488396L,"2fa48dc82b70ff7cbbc496f1c8614711abc2af6f4e537fc81bb1dec69b361959"),
        "title-troll.png" to Pair(2404732L,"7fc985bbdd416a0611554a9e860e2bb411a3eeea96b590d227895e8ba35fb0ac")
    )
    private val base = if(music) "https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/f66fb7be6321440494bc923cf42da30063940292/assets/audio/" else "https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/7b660adfee9e59044050910824152874fa1c1fa1/assets/landscape/"
    @Volatile private var ready = false
    @Volatile var status = "检查本地资源中…"
        private set
    companion object {
        private val musicBusy=AtomicBoolean()
        private val titleBusy=AtomicBoolean()
    }
    private val busy=if(music) musicBusy else titleBusy
    fun musicFile(path:String?):File? {
        if(!music||!ready||path==null||!path.startsWith("assets/audio/"))return null
        val name=path.removePrefix("assets/audio/")
        val spec=expected[name]?:return null
        return File(dir,name).takeIf{it.isFile && it.length()==spec.first}
    }
    private fun valid(name:String):Boolean {
        val file=File(dir,name)
        val spec=expected.getValue(name)
        if(!file.isFile || file.length()!=spec.first) return false
        val digest=MessageDigest.getInstance("SHA-256")
        file.inputStream().buffered().use { input ->
            val buf=ByteArray(65536)
            while(true){
                val n=input.read(buf)
                if(n<0) break
                digest.update(buf,0,n)
            }
        }
        return digest.digest().joinToString(""){"%02x".format(it)}==spec.second
    }
    fun scan(){
        ready=(!music||marker.isFile) && runCatching { expected.keys.all { valid(it) } }.getOrDefault(false)
        status=if(music){if(ready)"原曲包 V1 已安装 · 2/2" else "内置轻量版 · 原曲包 6.46 MB"} else if(ready)"高清原画已就绪 · 7/7" else "使用内置版 · 高清包 17.1 MB"
    }
    fun serve(path:String?):WebResourceResponse? {
        if(!ready || path==null || !path.startsWith("assets/landscape/title-") || !path.endsWith(".webp")) return null
        val name=path.removePrefix("assets/landscape/").removeSuffix(".webp")+".png"
        val spec=expected[name]?:return null
        val file=File(dir,name)
        if(file.length()!=spec.first) return null
        return runCatching { WebResourceResponse("image/png",null,file.inputStream()).apply {
            responseHeaders=mapOf("Cache-Control" to "no-store")
        } }.getOrNull()
    }
    private fun write(name:String,source:InputStream){
        val part=File(dir,"incoming.tmp")
        val spec=expected.getValue(name)
        try {
            val digest=MessageDigest.getInstance("SHA-256")
            var total=0L
            part.outputStream().buffered().use { out ->
                val buffer=ByteArray(65536)
                while(true){
                    val count=source.read(buffer)
                    if(count<0)break
                    total+=count
                    check(total<=spec.first)
                    digest.update(buffer,0,count)
                    out.write(buffer,0,count)
                }
            }
            check(total==spec.first && digest.digest().joinToString(""){"%02x".format(it)}==spec.second)
            check(part.renameTo(File(dir,name)))
        }finally{part.delete()}
    }
    private fun fetch(name:String){
        val conn=URL(base+name).openConnection() as HttpsURLConnection
        try {
            conn.connectTimeout=12000
            conn.readTimeout=20000
            conn.instanceFollowRedirects=false
            check(conn.responseCode==200)
            conn.inputStream.use { write(name,it) }
        } finally {conn.disconnect()}
    }
    fun start(uri:Uri?=null,clear:Boolean=false){
        if(!busy.compareAndSet(false,true))return
        status="正在检查资源…"
        Thread {
            try{
                if(clear){
                    ready=false
                    check(dir.deleteRecursively())
                    status="已清理 · 重启应用后使用内置版"
                }else{
                    check(dir.isDirectory||dir.mkdirs())
                    if(uri==null){
                        expected.keys.forEachIndexed { i,name ->
                            status="正在下载或校验 ${i+1}/${expected.size}"
                            if(!valid(name))fetch(name)
                        }
                    }else{
                        ZipInputStream(requireNotNull(ctx.contentResolver.openInputStream(uri)).buffered()).use { zip ->
                            val seen=mutableSetOf<String>()
                            while(true){
                                val entry=zip.nextEntry?:break
                                check(entry.name in expected && seen.add(entry.name))
                                status="正在导入 ${seen.size}/${expected.size}"
                                write(entry.name,zip)
                            }
                            check(seen==expected.keys)
                        }
                    }
                    check(expected.keys.all { valid(it) })
                    if(music)marker.writeText("v1")
                    ready=true
                    status=if(music)"原曲包已校验 · 重启应用后生效" else "高清包已就绪 · 重启应用后完整生效"
                }
            }catch(e:Exception){
                status=if(clear)"清理失败，请稍后重试" else if(uri!=null)"导入失败，请检查资源包和剩余空间" else "下载未完成，可重试或导入离线包"
            }finally{busy.set(false)}
        }.start()
    }
}
