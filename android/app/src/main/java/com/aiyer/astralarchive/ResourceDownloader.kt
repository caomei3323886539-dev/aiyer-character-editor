package com.aiyer.astralarchive

import android.content.Context
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.util.concurrent.ConcurrentHashMap
import javax.net.ssl.HttpsURLConnection

// Staging only. Never serves downloaded content to WebView.
class ResourceDownloader(context: Context) {
    private val connectivity = context.getSystemService(android.net.ConnectivityManager::class.java)
    private fun capabilities() = connectivity.activeNetwork?.let { connectivity.getNetworkCapabilities(it) }
    private fun unmetered() = capabilities()?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_NOT_METERED) == true
    private fun allowed(onlyUnmetered: Boolean): Boolean {
        val c = capabilities() ?: return false
        return c.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET) && (!onlyUnmetered || c.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_NOT_METERED))
    }
    private fun awaitNetwork(onlyUnmetered: Boolean) {
        val deadline = android.os.SystemClock.elapsedRealtime() + 60000L
        while (!allowed(onlyUnmetered)) {
            checkCancel()
            if (android.os.SystemClock.elapsedRealtime() >= deadline) throw IOException("网络暂不可用，已保留下载缓存，请恢复网络后重试")
            Thread.sleep(1000)
        }
    }
    private val root = File(context.cacheDir, "astral-resource-staging")
    private val hashPattern = Regex("[0-9a-f]{64}")
    @Volatile private var cancelled = false
    private val connections = ConcurrentHashMap.newKeySet<HttpsURLConnection>()
    private val busy = java.util.concurrent.atomic.AtomicBoolean(false)
    fun cancel() {
        cancelled = true
        connections.forEach { connection -> Thread { connection.disconnect() }.start() }
    }
    private fun checkCancel() {
        if (cancelled) throw java.io.InterruptedIOException("已取消资源下载")
    }
    // Must be called from a worker thread. A trusted manifest gate is required before exposing this method to UI.
    fun stage(clientCode: Long, resourceVersion: Long, entries: List<ResourceDiscovery.Entry>, progress: (Long, Long, String) -> Unit): List<File> {
        require(busy.compareAndSet(false, true)) { "资源下载正在进行" }
        cancelled = false
        val onlyUnmetered = unmetered()
        try {
            require(clientCode > 0 && resourceVersion > 0 && entries.size <= 10000)
            require(entries.map { it.path }.distinct().size == entries.size)
            for (e in entries) require(ResourcePolicy.valid(e.path, clientCode) && hashPattern.matches(e.sha256) && e.size in 1..100_000_000)
            val engine = ResourceDownloadEngine(
                stagingRoot = root,
                workers = 4,
                checkCancel = { checkCancel() },
                fetch = { url, part, size, onProgress ->
                    awaitNetwork(onlyUnmetered)
                    transfer(url, part, size, onlyUnmetered, onProgress)
                },
            )
            return engine.stage(
                clientCode,
                resourceVersion,
                entries.map { ResourceDownloadEngine.Item(it.path, it.size, it.sha256) },
                urlsFor = { item ->
                    val encoded = item.path.split('/').joinToString("/") { android.net.Uri.encode(it) }
                    ResourceSources.bases.map { "$it/$clientCode/$resourceVersion/$encoded" }
                },
                progress = progress,
            )
        } finally {
            connections.clear()
            busy.set(false)
        }
    }
    private fun transfer(url: String, part: File, size: Long, onlyUnmetered: Boolean, progress: (Long) -> Unit) {
        var offset = part.length()
        val startOffset = offset
        val c = ResourceSources.openHttps(url, null, followRedirects = true) { conn ->
            conn.setRequestProperty("Accept-Encoding", "identity")
            if (startOffset > 0) conn.setRequestProperty("Range", "bytes=$startOffset-")
        }
        connections.add(c)
        try {
            checkCancel()
            when (c.responseCode) {
                206 -> if (c.getHeaderField("Content-Range") != "bytes $offset-${size - 1}/$size") throw IOException("无效的续传范围")
                200 -> offset = 0
                else -> throw IOException("资源服务器 HTTP " + c.responseCode)
            }
            RandomAccessFile(part, "rw").use { out ->
                out.setLength(offset)
                out.seek(offset)
                c.inputStream.use { input ->
                    val buf = ByteArray(65536)
                    var last = 0L
                    while (true) {
                        checkCancel()
                        if (!allowed(onlyUnmetered)) {
                            out.fd.sync()
                            throw IOException("网络已切换，等待允许的网络")
                        }
                        val n = input.read(buf)
                        if (n < 0) break
                        if (offset + n > size) throw IOException("资源长度超限")
                        out.write(buf, 0, n)
                        offset += n
                        val now = android.os.SystemClock.elapsedRealtime()
                        if (now - last >= 200 || offset == size) {
                            progress(offset)
                            last = now
                        }
                    }
                }
                if (offset != size) throw IOException("资源下载不完整")
                out.fd.sync()
            }
        } finally {
            connections.remove(c)
            c.disconnect()
        }
    }
}
