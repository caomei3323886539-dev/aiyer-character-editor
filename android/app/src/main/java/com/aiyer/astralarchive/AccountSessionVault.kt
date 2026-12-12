package com.aiyer.astralarchive

import android.content.Context
import android.net.Uri
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import android.util.Base64
import android.webkit.WebView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Only the packaged landscape main frame can use the device's saved player session. */
internal class AccountSessionVault(context: Context, private val host: String) {
    private val storage = AtomicFile(File(context.noBackupFilesDir, "astral-account-session-v1"))
    private val alias = "astral-account-session-v1"
    private val aad = ("astral-player-session-v1:" + context.packageName).toByteArray(Charsets.UTF_8)
    private val worker = Executors.newSingleThreadExecutor()
    private val userPattern = Regex("^[a-fA-F0-9-]{36}$")
    private val tokenPattern = Regex("^[A-Za-z0-9._~+/=\\-]{8,4096}$")

    private fun key(create: Boolean): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias, null) as? SecretKey)?.let { return it }
        check(create)
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true).build())
            generateKey()
        }
    }

    private fun valid(uid: String, refresh: String) = userPattern.matches(uid) && tokenPattern.matches(refresh)

    private fun save(uid: String, refresh: String) {
        require(valid(uid, refresh))
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key(true))
        cipher.updateAAD(aad)
        val body = JSONObject().put("uid", uid).put("refresh", refresh).toString().toByteArray(Charsets.UTF_8)
        val encrypted = JSONObject().put("iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP))
            .put("payload", Base64.encodeToString(cipher.doFinal(body), Base64.NO_WRAP))
        val stream = storage.startWrite()
        try {
            stream.write(encrypted.toString().toByteArray(Charsets.UTF_8))
            storage.finishWrite(stream)
        } catch (e: Exception) {
            storage.failWrite(stream)
            throw e
        }
    }

    private fun read(): JSONObject? {
        if (!storage.baseFile.exists()) return null
        return try {
            val blob = storage.readFully()
            require(blob.size < 8192)
            val encrypted = JSONObject(blob.toString(Charsets.UTF_8))
            val iv = Base64.decode(encrypted.getString("iv"), Base64.NO_WRAP)
            require(iv.size == 12)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key(false), GCMParameterSpec(128, iv))
            cipher.updateAAD(aad)
            val body = JSONObject(cipher.doFinal(Base64.decode(encrypted.getString("payload"), Base64.NO_WRAP)).toString(Charsets.UTF_8))
            require(valid(body.getString("uid"), body.getString("refresh")))
            body
        } catch (_: Exception) {
            // A missing/invalid key, tampering, or unreadable ciphertext is never used.
            storage.delete()
            null
        }
    }

    fun install(web: WebView) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.addWebMessageListener(web, "AstralSessionVault", setOf("https://$host")) { view, message, origin, isMainFrame, reply ->
            val url = Uri.parse(view.url.orEmpty())
            if (!isMainFrame || origin.scheme != "https" || origin.host != host ||
                url.scheme != "https" || url.host != host || url.path != "/assets/android-landscape.html") return@addWebMessageListener
            val raw = message.data ?: return@addWebMessageListener
            if (raw.length > 4500) return@addWebMessageListener
            val request = try { JSONObject(raw) } catch (_: Exception) { return@addWebMessageListener }
            val id = request.optInt("id", 0)
            if (id <= 0) return@addWebMessageListener
            worker.execute {
                val response = JSONObject().put("id", id)
                try {
                    when (request.getString("op")) {
                        "read" -> response.put("value", read() ?: JSONObject.NULL)
                        "save" -> save(request.getString("uid"), request.getString("refresh"))
                        "clear" -> {
                            // Invalidate the key first even if file removal is interrupted.
                            val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
                            if (ks.containsAlias(alias)) ks.deleteEntry(alias)
                            storage.delete()
                            check(!storage.baseFile.exists())
                        }
                        else -> error("Unsupported operation")
                    }
                    response.put("ok", true)
                } catch (_: Exception) { response.put("ok", false) }
                view.post {
                    try { reply.postMessage(response.toString()) } catch (_: IllegalStateException) { }
                }
            }
        }
    }

    fun close() { worker.shutdown() }
}
