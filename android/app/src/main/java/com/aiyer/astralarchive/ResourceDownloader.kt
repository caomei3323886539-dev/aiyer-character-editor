package com.aiyer.astralarchive

import android.content.Context
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.security.MessageDigest
import javax.net.ssl.HttpsURLConnection

// Staging only. Never serves downloaded content to WebView.
class ResourceDownloader(context:Context) {
    private val connectivity=context.getSystemService(android.net.ConnectivityManager::class.java)
    private fun capabilities()=connectivity.activeNetwork?.let{connectivity.getNetworkCapabilities(it)}
    private fun unmetered()=capabilities()?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_NOT_METERED)==true
    private fun allowed(onlyUnmetered:Boolean):Boolean {
        val c=capabilities()?:return false
        return c.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET) && (!onlyUnmetered || c.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_NOT_METERED))
    }
    private fun awaitNetwork(onlyUnmetered:Boolean){
        val deadline=android.os.SystemClock.elapsedRealtime()+60000L
        while(!allowed(onlyUnmetered)){
            checkCancel()
            if(android.os.SystemClock.elapsedRealtime()>=deadline)throw IOException("网络暂不可用，已保留下载缓存，请恢复网络后重试")
            Thread.sleep(1000)
        }
    }
    private val root=File(context.cacheDir,"astral-resource-staging")
    private val hashPattern=Regex("[0-9a-f]{64}")
    @Volatile private var cancelled=false
    @Volatile private var active:HttpsURLConnection?=null
    private val busy=java.util.concurrent.atomic.AtomicBoolean(false)
    fun cancel(){cancelled=true;val c=active;Thread{c?.disconnect()}.start()}
    private fun checkCancel(){if(cancelled)throw java.io.InterruptedIOException("已取消资源下载")}
    private fun hash(file:File):String {
        val md=MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buf=ByteArray(65536)
            while(true){checkCancel();val n=input.read(buf);if(n<0)break;md.update(buf,0,n)}
        }
        return md.digest().joinToString(""){"%02x".format(it.toInt() and 255)}
    }
    // Must be called from a worker thread. A trusted manifest gate is required before exposing this method to UI.
    fun stage(clientCode:Long,resourceVersion:Long,entries:List<ResourceDiscovery.Entry>,progress:(Long,Long,String)->Unit):List<File>{
        require(busy.compareAndSet(false,true)){"资源下载正在进行"}
        cancelled=false
        val onlyUnmetered=unmetered()
        try {
            require(clientCode>0&&resourceVersion>0&&entries.size<=10000)
            require(entries.map{it.path}.distinct().size==entries.size)
            for(e in entries)require(ResourcePolicy.valid(e.path,clientCode)&&hashPattern.matches(e.sha256)&&e.size in 1..100_000_000)
            val total=entries.sumOf{it.size}
            require(total<=250_000_000){"资源包超出容量限制"}
            require(root.isDirectory||root.mkdirs())
            // One staging generation; remove older generations only, never user files.
            val dir=File(root,"$clientCode-$resourceVersion")
            root.listFiles()?.filter{it!=dir}?.forEach{require(it.deleteRecursively())}
            require(dir.isDirectory||dir.mkdirs())
            // Keep verified and partial objects for the same signed generation across subset requests.
            // The downloader never serves staging files; activation revalidates every digest.
            require(dir.listFiles()?.all{it.isFile&&it.name.matches(Regex("[0-9a-f]{64}(\\.part)?"))}!=false)
            var done=0L
            var preferredBaseIndex=0
            val result=mutableListOf<File>()
            for(e in entries){
                checkCancel()
                val final=File(dir,e.sha256)
                val part=File(dir,e.sha256+".part")
                if(final.isFile&&final.length()==e.size&&hash(final)==e.sha256){
                    part.delete();done+=e.size;result.add(final);progress(done,total,e.path);continue
                }
                if(final.exists())require(final.delete())
                if(part.length()>e.size)require(part.delete())
                require(dir.usableSpace>=e.size-part.length()+8_000_000){"存储空间不足"}
                val encoded=e.path.split('/').joinToString("/"){android.net.Uri.encode(it)}
                val urls=ResourceSources.bases.map{"$it/$clientCode/$resourceVersion/$encoded"}
                var failure:IOException?=null
                val attempts=maxOf(3,urls.size)
                for(attempt in 1..attempts){
                    checkCancel()
                    val index=(preferredBaseIndex+attempt-1)%urls.size
                    try {
                        if(part.length()!=e.size){awaitNetwork(onlyUnmetered);transfer(urls[index],part,e.size,onlyUnmetered){progress(done+it,total,e.path)}}
                        if(part.length()!=e.size||hash(part)!=e.sha256){part.delete();throw IOException("资源完整性校验失败")}
                        checkCancel()
                        if(!part.renameTo(final))throw IOException("资源缓存写入失败")
                        preferredBaseIndex=index
                        failure=null;break
                    }catch(ex:IOException){checkCancel();failure=ex;if(attempt<attempts)Thread.sleep(250L*attempt)}
                }
                failure?.let{throw it}
                done+=e.size;result.add(final);progress(done,total,e.path)
            }
            return result
        }finally{active=null;busy.set(false)}
    }
    private fun transfer(url:String,part:File,size:Long,onlyUnmetered:Boolean,progress:(Long)->Unit){
        var offset=part.length()
        val startOffset=offset
        val c=ResourceSources.openHttps(url,null,followRedirects=true){conn->
            conn.setRequestProperty("Accept-Encoding","identity")
            if(startOffset>0)conn.setRequestProperty("Range","bytes=$startOffset-")
        }
        active=c
        try{
            checkCancel()
            when(c.responseCode){
                206 -> if(c.getHeaderField("Content-Range")!="bytes $offset-${size-1}/$size")throw IOException("无效的续传范围")
                200 -> offset=0
                else -> throw IOException("资源服务器 HTTP "+c.responseCode)
            }
            RandomAccessFile(part,"rw").use{out->
                out.setLength(offset);out.seek(offset)
                c.inputStream.use{input->
                    val buf=ByteArray(65536);var last=0L
                    while(true){checkCancel();if(!allowed(onlyUnmetered)){out.fd.sync();throw IOException("网络已切换，等待允许的网络")};val n=input.read(buf);if(n<0)break
                        if(offset+n>size)throw IOException("资源长度超限")
                        out.write(buf,0,n);offset+=n
                        val now=android.os.SystemClock.elapsedRealtime()
                        if(now-last>=200||offset==size){progress(offset);last=now}
                    }
                }
                if(offset!=size)throw IOException("资源下载不完整")
                out.fd.sync()
            }
        }finally{active=null;c.disconnect()}
    }
}
