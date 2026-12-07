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
    @Test fun testSignedExpandedGenerationAndRecovery() {
        val context=InstrumentationRegistry.getInstrumentation().targetContext
        val sandbox=File(context.cacheDir,"engine-rc-"+java.util.UUID.randomUUID())
        assertTrue(sandbox.mkdirs())
        try {
            val isolated=object:ContextWrapper(context){override fun getFilesDir():File=sandbox}
            val key=java.security.KeyPairGenerator.getInstance("RSA").apply{initialize(2048)}.generateKeyPair()
            val code=ResourcePolicy.MIN_ENGINE_CODE
            val engine=ResourceIntegrity.isolatedTest(isolated,key.public,code)
            val paths=listOf("assets/mailbox-v1/test-fixture.png","assets/navigation/test-fixture.png")
            fun hash(bytes:ByteArray)=MessageDigest.getInstance("SHA-256").digest(bytes).joinToString(""){"%02x".format(it.toInt() and 255)}
            fun manifest(version:Long,payload:ByteArray):Pair<ByteArray,ByteArray>{
                val digest=hash(payload)
                val entries=org.json.JSONArray()
                for(p in paths)entries.put(org.json.JSONObject().put("path",p).put("size",payload.size).put("sha256",digest))
                val modules=org.json.JSONObject()
                for(k in listOf("art","ui","motion","audio","element","world","config","data")){
                    val rows=if(k=="ui")paths.sorted() else emptyList()
                    val raw=rows.joinToString(""){it+"\t"+payload.size+"\t"+digest+"\n"}
                    modules.put(k,org.json.JSONObject().put("sha256",hash(raw.toByteArray(Charsets.US_ASCII))).put("count",rows.size).put("size",rows.size*payload.size).put("version",if(k=="ui")version else 1))
                }
                val raw=org.json.JSONObject().put("schema",1).put("clientVersionCode",code).put("resourceVersion",version).put("files",entries).put("modules",modules).toString().toByteArray()
                val sig=java.security.Signature.getInstance("SHA256withRSA").run{initSign(key.private);update(raw);sign()}
                return raw to sig
            }
            val first="fixture generation one".toByteArray()
            val second="fixture generation two".toByteArray()
            val staged=File(sandbox,"stage")
            val (raw1,sig1)=manifest(1,first)
            assertEquals(1,engine.plan(raw1,sig1).second.size)
            staged.writeBytes(first);engine.activate(raw1,sig1,mapOf(hash(first) to staged))
            assertEquals(paths.toSet(),engine.snapshot().keys)
            assertEquals(1L,engine.savedIndex().getLong("version"))
            val (raw2,sig2)=manifest(2,second)
            staged.writeBytes(second)
            engine.activate(raw2,sig2,mapOf(hash(second) to staged))
            assertEquals(2L,engine.savedIndex().getLong("version"))
            engine.snapshot().values.first().writeBytes(byteArrayOf(0))
            val recovered=engine.snapshot()
            assertEquals(paths.toSet(),recovered.keys)
            assertTrue(recovered.values.all{it.readBytes().contentEquals(first)})
            assertFalse(engine.isNew(2))
            assertTrue(engine.isNew(3))
            assertEquals(1L,engine.savedIndex().getLong("version"))
        }finally{sandbox.deleteRecursively()}
    }

    @Test fun testIndependentAudioActivationAndRecovery(){
        val context=InstrumentationRegistry.getInstrumentation().targetContext
        val sandbox=File(context.cacheDir,"audio-independent-"+java.util.UUID.randomUUID())
        assertTrue(sandbox.mkdirs())
        try{
            val isolated=object:ContextWrapper(context){override fun getFilesDir():File=sandbox}
            val key=java.security.KeyPairGenerator.getInstance("RSA").apply{initialize(2048)}.generateKeyPair()
            val code=ResourcePolicy.MIN_ENGINE_CODE
            val engine=ResourceIntegrity.isolatedTest(isolated,key.public,code)
            fun hash(b:ByteArray)=MessageDigest.getInstance("SHA-256").digest(b).joinToString(""){"%02x".format(it.toInt() and 255)}
            val audio="assets/audio/fixture.mp3";val ui="assets/navigation/fixture.png"
            fun fixture(v:Long):Triple<ByteArray,ByteArray,Map<String,File>>{
                val payloads=mapOf(audio to "audio-$v".toByteArray(),ui to "ui-$v".toByteArray())
                val rows=org.json.JSONArray()
                for((p,b) in payloads)rows.put(org.json.JSONObject().put("path",p).put("size",b.size).put("sha256",hash(b)))
                val modules=org.json.JSONObject()
                for(k in listOf("art","ui","motion","audio","element","world","config","data")){
                    val group=payloads.filterKeys{ResourceModules.category(it)==k}.toSortedMap()
                    val raw=group.entries.joinToString(""){(p,b)->p+"\t"+b.size+"\t"+hash(b)+"\n"}
                    modules.put(k,org.json.JSONObject().put("sha256",hash(raw.toByteArray())).put("count",group.size).put("size",group.values.sumOf{it.size}).put("version",if(group.isEmpty())1L else v))
                }
                val raw=org.json.JSONObject().put("schema",1).put("clientVersionCode",code).put("resourceVersion",v).put("files",rows).put("modules",modules).toString().toByteArray()
                val sig=java.security.Signature.getInstance("SHA256withRSA").run{initSign(key.private);update(raw);sign()}
                val staged=payloads.values.associate{b->hash(b) to File(sandbox,hash(b)).apply{writeBytes(b)}}
                return Triple(raw,sig,staged)
            }
            val (r1,s1,f1)=fixture(1);engine.activate(r1,s1,f1)
            val (r2,s2,f2)=fixture(2);assertTrue(engine.audioIsNew(r2,s2))
            val plan=engine.audioPlan(r2,s2);assertEquals(listOf(audio),plan.map{it.path})
            engine.activateAudio(r2,s2,f2.filterKeys{it==plan[0].sha256})
            assertEquals("audio-2",engine.snapshot().getValue(audio).readText())
            assertEquals("ui-1",engine.snapshot().getValue(ui).readText())
            assertEquals(1L,engine.savedIndex().getLong("version"))
            assertEquals(2L,engine.savedIndex().getJSONObject("modules").getJSONObject("audio").getLong("version"))
            assertFalse(engine.audioIsNew(r2,s2))
            assertTrue(engine.isNew(2))
            assertEquals(listOf(ui),engine.plan(r2,s2).second.map{it.path})
            val (r3,s3,f3)=fixture(3);engine.activateAudio(r3,s3,f3)
            engine.snapshot().getValue(audio).writeText("bad")
            assertEquals("audio-2",engine.snapshot().getValue(audio).readText())
            assertEquals("ui-1",engine.snapshot().getValue(ui).readText())
            assertFalse(engine.audioIsNew(r3,s3))
            engine.activate(r2,s2,f2)
            assertEquals("ui-2",engine.snapshot().getValue(ui).readText())
            assertEquals("audio-2",engine.snapshot().getValue(audio).readText())
        }finally{sandbox.deleteRecursively()}
    }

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
