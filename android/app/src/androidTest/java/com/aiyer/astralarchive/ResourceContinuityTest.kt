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
            val entry = ResourceDiscovery.Entry("assets/landscape/test.png", bytes.size.toLong(), hash)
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
