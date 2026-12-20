package com.aiyer.astralarchive

import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference

/** Concurrent staging downloads. Android networking stays in ResourceDownloader. */
internal class ResourceDownloadEngine(
    private val stagingRoot: File,
    private val workers: Int = 4,
    private val checkCancel: () -> Unit,
    private val fetch: (url: String, part: File, size: Long, progress: (Long) -> Unit) -> Unit,
    private val pause: (Long) -> Unit = { Thread.sleep(it) },
) {
    data class Item(val path: String, val size: Long, val sha256: String)

    fun stage(
        clientCode: Long,
        resourceVersion: Long,
        entries: List<Item>,
        urlsFor: (Item) -> List<String>,
        progress: (Long, Long, String) -> Unit,
    ): List<File> {
        require(clientCode > 0 && resourceVersion > 0 && entries.size <= 10000)
        require(entries.map { it.path }.distinct().size == entries.size)
        val total = entries.sumOf { it.size }
        require(total <= 250_000_000) { "资源包超出容量限制" }
        require(stagingRoot.isDirectory || stagingRoot.mkdirs())
        val dir = File(stagingRoot, "$clientCode-$resourceVersion")
        stagingRoot.listFiles()?.filter { it != dir }?.forEach { require(it.deleteRecursively()) }
        require(dir.isDirectory || dir.mkdirs())
        require(dir.listFiles()?.all { it.isFile && it.name.matches(Regex("[0-9a-f]{64}(\\.part)?")) } != false)

        val completed = AtomicLong(0)
        val inflight = ConcurrentHashMap<String, Long>()
        val reserved = AtomicLong(0)
        val preferredBaseIndex = AtomicInteger(0)
        val abort = AtomicReference<Throwable?>(null)
        val progressLock = Any()
        val spaceLock = Any()
        val results = arrayOfNulls<File>(entries.size)

        fun emit(path: String) {
            val done = (completed.get() + inflight.values.sum()).coerceAtMost(total)
            synchronized(progressLock) { progress(done, total, path) }
        }

        fun guard() {
            checkCancel()
            abort.get()?.let { throw it }
        }

        fun downloadOne(index: Int, entry: Item) {
            guard()
            val final = File(dir, entry.sha256)
            val part = File(dir, entry.sha256 + ".part")
            if (final.isFile && final.length() == entry.size && hash(final) == entry.sha256) {
                part.delete()
                completed.addAndGet(entry.size)
                inflight.remove(entry.sha256)
                results[index] = final
                emit(entry.path)
                return
            }
            if (final.exists()) require(final.delete())
            if (part.length() > entry.size) require(part.delete())
            val need = (entry.size - part.length()).coerceAtLeast(0)
            synchronized(spaceLock) {
                require(dir.usableSpace >= reserved.get() + need + 8_000_000) { "存储空间不足" }
                reserved.addAndGet(need)
            }
            try {
                val urls = urlsFor(entry)
                require(urls.isNotEmpty())
                var failure: IOException? = null
                val attempts = maxOf(3, urls.size)
                for (attempt in 1..attempts) {
                    guard()
                    val base = preferredBaseIndex.get()
                    val urlIndex = (base + attempt - 1) % urls.size
                    try {
                        if (part.length() != entry.size) {
                            inflight[entry.sha256] = part.length()
                            emit(entry.path)
                            fetch(urls[urlIndex], part, entry.size) { current ->
                                inflight[entry.sha256] = current
                                emit(entry.path)
                            }
                        }
                        if (part.length() != entry.size || hash(part) != entry.sha256) {
                            part.delete()
                            throw IOException("资源完整性校验失败")
                        }
                        guard()
                        if (!part.renameTo(final)) throw IOException("资源缓存写入失败")
                        preferredBaseIndex.set(urlIndex)
                        failure = null
                        break
                    } catch (ex: IOException) {
                        guard()
                        failure = ex
                        if (attempt < attempts) pause(250L * attempt)
                    }
                }
                failure?.let { throw it }
                inflight.remove(entry.sha256)
                completed.addAndGet(entry.size)
                results[index] = final
                emit(entry.path)
            } finally {
                reserved.addAndGet(-need)
            }
        }

        if (entries.isEmpty()) return emptyList()
        val pool = Executors.newFixedThreadPool(workers.coerceIn(1, entries.size))
        try {
            val futures = entries.mapIndexed { index, entry ->
                pool.submit {
                    try {
                        downloadOne(index, entry)
                    } catch (error: Throwable) {
                        abort.compareAndSet(null, error)
                        throw error
                    }
                }
            }
            var first: Throwable? = null
            for (future in futures) {
                try {
                    future.get()
                } catch (error: Exception) {
                    val cause = error.cause ?: error
                    if (first == null) first = cause
                }
            }
            first?.let { throw it }
        } finally {
            pool.shutdownNow()
        }
        return results.map { requireNotNull(it) }
    }

    private fun hash(file: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buf = ByteArray(65536)
            while (true) {
                checkCancel()
                val n = input.read(buf)
                if (n < 0) break
                md.update(buf, 0, n)
            }
        }
        return md.digest().joinToString("") { "%02x".format(it.toInt() and 255) }
    }
}
