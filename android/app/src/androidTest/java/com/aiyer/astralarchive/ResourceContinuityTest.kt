package com.aiyer.astralarchive

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Test
import org.junit.Assert.*
import org.junit.runner.RunWith
import android.content.ContextWrapper
import java.io.File
import java.security.MessageDigest

@RunWith(AndroidJUnit4::class)
class ResourceContinuityTest {
    @Test fun testAudioRangeResponses() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val file = File.createTempFile("audio-range-", ".mp3", context.cacheDir)
        val bytes = ByteArray(256) { it.toByte() }
        file.writeBytes(bytes)
        try {
            fun verify(range: String?, status: Int, expected: ByteArray, contentRange: String? = null) {
                val response = AudioResourceResponse.serve(file, "audio/mpeg", range)
                response.data.use { input ->
                    assertEquals(status, response.statusCode)
                    assertEquals("audio/mpeg", response.mimeType)
                    assertEquals("bytes", response.responseHeaders["Accept-Ranges"])
                    assertEquals(expected.size.toString(), response.responseHeaders["Content-Length"])
                    assertEquals(contentRange, response.responseHeaders["Content-Range"])
                    assertArrayEquals(expected, input.readBytes())
                }
            }
            verify(null, 200, bytes)
            verify("bytes=10-19", 206, bytes.copyOfRange(10,20), "bytes 10-19/256")
            verify("bytes=250-", 206, bytes.copyOfRange(250,256), "bytes 250-255/256")
            verify("bytes=-6", 206, bytes.copyOfRange(250,256), "bytes 250-255/256")
            verify("bytes=254-999", 206, bytes.copyOfRange(254,256), "bytes 254-255/256")
            for (range in listOf("bytes=256-", "bytes=20-10", "bytes=-0", "bytes=0-1,4-5", "bytes=999999999999999999999-", "bytes=-")) {
                verify(range, 416, byteArrayOf(), "bytes */256")
            }
        } finally { file.delete() }
    }

    @Test fun testHistoricalDigestReuseAndCorruption() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val sandbox = File(context.cacheDir, "continuity-test-" + java.util.UUID.randomUUID())
        assertTrue(sandbox.mkdirs())
        try {
            val isolated = object : ContextWrapper(context) {
                override fun getFilesDir(): File = sandbox
            }
            val code = context.packageManager.getPackageInfo(context.packageName, 0).longVersionCode
            val bytes = "isolated resource fixture".toByteArray()
            val hash = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it.toInt() and 255) }
            val old = File(sandbox, "astral-media/${code-1}/v1")
            assertTrue(old.mkdirs())
            val source = File(old, hash)
            source.writeBytes(bytes)
            val integrity = ResourceIntegrity(isolated)
            val indexMethod = ResourceIntegrity::class.java.getDeclaredMethod("cacheIndex").apply { isAccessible = true }
            val reuseMethod = ResourceIntegrity::class.java.getDeclaredMethod("reusable", ResourceDiscovery.Entry::class.java, Map::class.java).apply { isAccessible = true }
            val entry = ResourceDiscovery.Entry("assets/audio/test.mp3", bytes.size.toLong(), hash)
            val index = indexMethod.invoke(integrity)
            assertEquals(source, reuseMethod.invoke(integrity, entry, index))
            val materialize = ResourceIntegrity::class.java.getDeclaredMethod("materialize", File::class.java, File::class.java, ResourceDiscovery.Entry::class.java, Boolean::class.javaPrimitiveType!!).apply { isAccessible = true }
            val linked = File(sandbox, "linked")
            materialize.invoke(integrity, source, linked, entry, true)
            assertTrue(linked.readBytes().contentEquals(bytes))
            val probe = File(sandbox, "link-probe")
            val supportsLink = try {
                android.system.Os.link(source.absolutePath, probe.absolutePath)
                true
            } catch (ex: android.system.ErrnoException) {
                android.util.Log.i("ResourceContinuityTest", "Hard link unavailable: errno=" + ex.errno)
                false
            }
            val sameInode = android.system.Os.stat(source.path).st_ino == android.system.Os.stat(linked.path).st_ino
            assertEquals("Materialization must follow filesystem capability", supportsLink, sameInode)
            if (!supportsLink) assertTrue(linked.readBytes().contentEquals(bytes))
            probe.delete()
            val copied = File(sandbox, "copied")
            materialize.invoke(integrity, source, copied, entry, false)
            assertTrue(copied.readBytes().contentEquals(bytes))
            assertFalse(android.system.Os.stat(source.path).st_ino == android.system.Os.stat(copied.path).st_ino)
            source.writeBytes(ByteArray(bytes.size))
            assertNull(reuseMethod.invoke(integrity, entry, index))
            assertTrue(copied.readBytes().contentEquals(bytes))
        } finally { sandbox.deleteRecursively() }
    }

    @Test fun testAutomaticRecoveryPreservesHighestVersion() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val sandbox = File(context.cacheDir, "recovery-test-" + java.util.UUID.randomUUID())
        assertTrue(sandbox.mkdirs())
        try {
            val isolated = object : ContextWrapper(context) {
                override fun getFilesDir(): File = sandbox
            }
            val code = context.packageManager.getPackageInfo(context.packageName, 0).longVersionCode
            val root = File(sandbox, "astral-media/$code")
            assertTrue(root.mkdirs())
            val pointer = File(root, "active.json")
            pointer.writeText(org.json.JSONObject().put("active", 5).put("previous", 4).put("highest", 7).toString())
            for (v in listOf(4, 5)) {
                val dir = File(root, "v$v")
                assertTrue(dir.mkdirs())
                File(dir, "manifest.json").writeText("{}")
                File(dir, "manifest.sig").writeBytes(ByteArray(384))
            }
            val integrity = ResourceIntegrity(isolated)
            assertTrue(integrity.snapshot().isEmpty())
            val recovered = org.json.JSONObject(pointer.readText())
            assertEquals(0L, recovered.getLong("active"))
            assertEquals(0L, recovered.getLong("previous"))
            assertEquals(7L, recovered.getLong("highest"))
            assertFalse(integrity.isNew(7))
            assertTrue(integrity.isNew(8))
            assertTrue(ResourceIntegrity(isolated).snapshot().isEmpty())
        } finally { sandbox.deleteRecursively() }
    }

    @Test fun testRejectInvalidSignatureAndPreserveRollbackFloor() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val sandbox = File(context.cacheDir, "continuity-test-" + java.util.UUID.randomUUID())
        assertTrue(sandbox.mkdirs())
        try {
            val isolated = object : ContextWrapper(context) {
                override fun getFilesDir(): File = sandbox
            }
            val code = context.packageManager.getPackageInfo(context.packageName, 0).longVersionCode
            val root = File(sandbox, "astral-media/$code")
            assertTrue(root.mkdirs())
            val pointer = File(root, "active.json")
            val original = org.json.JSONObject().put("active", 3).put("previous", 2).put("highest", 3).toString()
            pointer.writeText(original)
            val integrity = ResourceIntegrity(isolated)
            val raw = org.json.JSONObject().put("schema", 1).put("clientVersionCode", code).put("resourceVersion", 4).put("files", org.json.JSONArray()).toString().toByteArray()
            val invalid = ByteArray(384)
            assertTrue(runCatching { integrity.plan(raw, invalid) }.isFailure)
            assertTrue(runCatching { integrity.activate(raw, invalid, emptyMap()) }.isFailure)
            assertEquals(original, pointer.readText())
            assertFalse(File(root, "v4").exists())
            integrity.rollback()
            val rolled = org.json.JSONObject(pointer.readText())
            assertEquals(2L, rolled.getLong("active"))
            assertEquals(3L, rolled.getLong("highest"))
            assertFalse(integrity.isNew(3))
            assertTrue(integrity.isNew(4))
            // Missing signed snapshot must fall back to packaged assets.
            assertTrue(integrity.snapshot().isEmpty())
        } finally { sandbox.deleteRecursively() }
    }
}
