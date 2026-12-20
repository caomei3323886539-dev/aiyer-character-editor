package com.aiyer.astralarchive

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.io.IOException
import java.io.InterruptedIOException
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.io.path.createTempDirectory

class ResourceDownloadEngineTest {
    private fun sha256(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it.toInt() and 255) }

    private fun item(path: String, payload: ByteArray) =
        ResourceDownloadEngine.Item(path, payload.size.toLong(), sha256(payload))

    @Test
    fun downloadsSmallFilesConcurrentlyAndPreservesOrder() {
        val root = createTempDirectory("astral-dl").toFile()
        val payloads = (1..8).map { index -> "file-$index".repeat(40).toByteArray() }
        val entries = payloads.mapIndexed { index, bytes -> item("assets/landscape/f$index.png", bytes) }
        val active = AtomicInteger(0)
        val peak = AtomicInteger(0)
        val engine = ResourceDownloadEngine(
            stagingRoot = root,
            workers = 4,
            checkCancel = {},
            fetch = { url, part, size, progress ->
                val now = active.incrementAndGet()
                peak.updateAndGet { current -> maxOf(current, now) }
                try {
                    Thread.sleep(40)
                    val body = payloads[url.substringAfterLast('f').substringBefore('.').toInt()]
                    part.writeBytes(body)
                    progress(size)
                } finally {
                    active.decrementAndGet()
                }
            },
            pause = {},
        )
        val progressEvents = mutableListOf<Long>()
        val files = engine.stage(301, 2, entries, { listOf("https://example.test/" + it.path.substringAfterLast('/')) }) { done, total, _ ->
            synchronized(progressEvents) { progressEvents.add(done) }
            assertTrue(done in 0..total)
        }
        assertEquals(entries.map { it.sha256 }, files.map { it.name })
        files.forEachIndexed { index, file -> assertArrayEquals(payloads[index], file.readBytes()) }
        assertTrue("expected overlapping workers, peak=$peak", peak.get() in 2..4)
        assertEquals(payloads.sumOf { it.size }.toLong(), progressEvents.maxOrNull())
        root.deleteRecursively()
    }

    @Test
    fun reusesVerifiedFilesAndResumesPartialBytes() {
        val root = createTempDirectory("astral-dl").toFile()
        val ready = "already-verified".toByteArray()
        val resume = "resume-payload-bytes".toByteArray()
        val readyItem = item("assets/landscape/ready.png", ready)
        val resumeItem = item("assets/landscape/resume.png", resume)
        val dir = File(root, "301-3").apply { mkdirs() }
        File(dir, readyItem.sha256).writeBytes(ready)
        File(dir, resumeItem.sha256 + ".part").writeBytes(resume.copyOf(6))
        val fetches = ConcurrentHashMap.newKeySet<String>()
        val engine = ResourceDownloadEngine(
            stagingRoot = root,
            workers = 3,
            checkCancel = {},
            fetch = { url, part, size, progress ->
                fetches.add(url)
                val existing = if (part.exists()) part.readBytes() else ByteArray(0)
                assertArrayEquals(resume.copyOf(6), existing)
                part.appendBytes(resume.copyOfRange(6, resume.size))
                progress(size)
            },
            pause = {},
        )
        val files = engine.stage(301, 3, listOf(readyItem, resumeItem), { listOf("https://example.test/" + it.path) }) { _, _, _ -> }
        assertArrayEquals(ready, files[0].readBytes())
        assertArrayEquals(resume, files[1].readBytes())
        assertEquals(setOf("https://example.test/assets/landscape/resume.png"), fetches)
        assertFalse(File(dir, resumeItem.sha256 + ".part").exists())
        root.deleteRecursively()
    }

    @Test
    fun fallsBackAcrossMirrorsAndRejectsCorruptPayloads() {
        val root = createTempDirectory("astral-dl").toFile()
        val payload = "mirror-ok".toByteArray()
        val entry = item("assets/landscape/mirror.png", payload)
        val attempts = mutableListOf<String>()
        val engine = ResourceDownloadEngine(
            stagingRoot = root,
            workers = 2,
            checkCancel = {},
            fetch = { url, part, _, progress ->
                attempts.add(url)
                if (url.contains("bad")) {
                    part.writeBytes("nope".toByteArray())
                    progress(4)
                } else {
                    part.writeBytes(payload)
                    progress(payload.size.toLong())
                }
            },
            pause = {},
        )
        val files = engine.stage(
            301,
            4,
            listOf(entry),
            { listOf("https://bad.example/mirror.png", "https://good.example/mirror.png") },
        ) { _, _, _ -> }
        assertArrayEquals(payload, files.single().readBytes())
        assertTrue(attempts.first().contains("bad"))
        assertTrue(attempts.any { it.contains("good") })
        root.deleteRecursively()
    }

    @Test
    fun cancellationStopsRemainingWork() {
        val root = createTempDirectory("astral-dl").toFile()
        val payloads = (1..6).map { "cancel-$it".toByteArray() }
        val entries = payloads.mapIndexed { index, bytes -> item("assets/landscape/c$index.png", bytes) }
        val started = CountDownLatch(1)
        val cancelled = AtomicInteger(0)
        val engine = ResourceDownloadEngine(
            stagingRoot = root,
            workers = 3,
            checkCancel = {
                if (cancelled.get() == 1) throw InterruptedIOException("已取消资源下载")
            },
            fetch = { url, part, size, progress ->
                started.countDown()
                Thread.sleep(80)
                if (cancelled.get() == 1) throw InterruptedIOException("已取消资源下载")
                val index = url.substringAfterLast('c').substringBefore('.').toInt()
                part.writeBytes(payloads[index])
                progress(size)
            },
            pause = {},
        )
        val worker = Thread {
            try {
                engine.stage(301, 5, entries, { listOf("https://example.test/" + it.path) }) { _, _, _ -> }
                fail("expected cancellation")
            } catch (error: Exception) {
                val cause = generateSequence<Throwable>(error) { it.cause }.first { it is InterruptedIOException || it is IOException }
                assertTrue(cause is InterruptedIOException || cause.message?.contains("取消") == true)
            }
        }
        worker.start()
        assertTrue(started.await(2, TimeUnit.SECONDS))
        cancelled.set(1)
        worker.join(4000)
        assertFalse(worker.isAlive)
        root.deleteRecursively()
    }

    @Test
    fun failedDownloadDoesNotCommitPartialStaging() {
        val root = createTempDirectory("astral-dl").toFile()
        val payload = "will-fail".toByteArray()
        val entry = item("assets/landscape/fail.png", payload)
        val engine = ResourceDownloadEngine(
            stagingRoot = root,
            workers = 2,
            checkCancel = {},
            fetch = { _, part, _, _ ->
                part.writeBytes("corrupt".toByteArray())
                throw IOException("资源服务器 HTTP 500")
            },
            pause = {},
        )
        try {
            engine.stage(301, 6, listOf(entry), { listOf("https://example.test/fail") }) { _, _, _ -> }
            fail("expected download failure")
        } catch (error: IOException) {
            assertTrue(error.message!!.contains("HTTP 500") || error.message!!.contains("完整性"))
        }
        val dir = File(root, "301-6")
        assertFalse(File(dir, entry.sha256).exists())
        root.deleteRecursively()
    }
}
