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

internal class RecruitPack(private val context:Context){
    private val base=File(context.noBackupFilesDir,"recruitment")
    private val dir=File(base,"v1")
    private val origin="https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/cb9c477b12b7f029f097e5b89907bdf2a65da4e0/"
    private val specs=mapOf(
        "assets/recruitment/felicia.webp" to Pair(429546L,"841a1224cfb570987d54ef0d9ee2deffbba3d687b1a03689ed216203fcc5664f"),
        "assets/lobby-recruit-carousel/limited-felicia.png" to Pair(1202607L,"485d6c4ee708d19d1923d8e15a6b4855bfbda5873fa6201c051edbade744b9f5"),
        "assets/lobby-recruit-carousel/limited-slaytia.png" to Pair(778828L,"0cc27675b1a57019dde2314867ccd872a2463eb3f797034b954c7b7186988585"),
        "assets/recruitment/regular-stars-showcase.webp" to Pair(1643022L,"18d6b46fc94e4f2ca19f07a4df072569752790707f57f6caa5b1d6abafce7ab8"),
        "assets/lobby-recruit-carousel/regular-stars.png" to Pair(581202L,"43c6c905bb0769a6182403f8b0a8d6b95f1b3bf8963d23001c812941eb5e362d"),
        "assets/recruitment/slaytia.webp" to Pair(193474L,"33863483a7e13a2f0ff776b8bb37172037cd26617f41a58f0ce3b573590dd223")
    )
    private val byName=specs.keys.associateBy{it.substringAfterLast('/')}
    companion object { private val locked=AtomicBoolean() }
    @Volatile private var active=false
    @Volatile var status="检查招募资源…"
        private set
    private fun transfer(path:String,input:InputStream,target:File?=null) {
        val spec=specs.getValue(path)
        val hash=MessageDigest.getInstance("SHA-256")
        val buf=ByteArray(65536)
        var bytes=0L
        target?.outputStream()?.buffered().use { out ->
            while(true){
                val n=input.read(buf)
                if(n<0)break
                bytes+=n
                check(bytes<=spec.first)
                hash.update(buf,0,n)
                out?.write(buf,0,n)
            }
        }
        check(bytes==spec.first && hash.digest().joinToString(""){"%02x".format(it)}==spec.second)
    }
    fun scan(){
        active=byName.all{(name,path)->runCatching{File(dir,name).inputStream().use{transfer(path,it)}}.isSuccess}
        status=if(active)"高清版已安装 · 3 个卡池" else "内置预览 · 高清包 4.83 MB"
    }
    fun serve(path:String?):WebResourceResponse?{
        if(!active||path==null||path !in specs)return null
        val f=File(dir,path.substringAfterLast('/'))
        if(f.length()!=specs.getValue(path).first)return null
        return runCatching{WebResourceResponse(if(path.endsWith(".png"))"image/png" else "image/webp",null,f.inputStream()).apply{
            responseHeaders=mapOf("Cache-Control" to "no-store")
        }}.getOrNull()
    }
    fun start(uri:Uri?=null,clear:Boolean=false){
        if(!locked.compareAndSet(false,true))return
        status="准备招募资源…"
        Thread{
            val stage=File(base,"incoming")
            try{
                if(clear){
                    active=false
                    check(dir.deleteRecursively())
                    status="已清理 · 使用内置预览"
                    return@Thread
                }
                if(active){status="高清版已安装 · 3 个卡池";return@Thread}
                check(stage.deleteRecursively()&&stage.mkdirs())
                val seen=mutableSetOf<String>()
                if(uri!=null){
                    ZipInputStream(requireNotNull(context.contentResolver.openInputStream(uri)).buffered()).use{zip->
                        while(true){
                            val entry=zip.nextEntry?:break
                            val path=byName.getValue(entry.name)
                            check(!entry.isDirectory && seen.add(path))
                            status="校验招募插画 "+seen.size+"/6"
                            transfer(path,zip,File(stage,entry.name))
                        }
                    }
                }else{
                    for((name,path) in byName){
                        status="下载招募插画 "+(seen.size+1)+"/6"
                        val conn=URL(origin+path).openConnection() as HttpsURLConnection
                        try{
                            conn.connectTimeout=12000
                            conn.readTimeout=30000
                            conn.instanceFollowRedirects=false
                            check(conn.responseCode==200)
                            conn.inputStream.use{transfer(path,it,File(stage,name))}
                            seen.add(path)
                        }finally{conn.disconnect()}
                    }
                }
                check(seen==specs.keys)
                check(dir.deleteRecursively() && stage.renameTo(dir))
                active=true
                status="高清版已安装 · 3 个卡池"
            }catch(e:Exception){
                status=when{
                    clear -> "清理失败，请重试"
                    uri!=null -> "导入失败，请选择完整招募 ZIP"
                    else -> "下载或校验失败，继续使用预览图，可导入 ZIP"
                }
            }finally{stage.deleteRecursively();locked.set(false)}
        }.start()
    }
}
