package com.aiyer.astralarchive

import android.net.Network
import java.io.IOException
import java.net.URL
import javax.net.ssl.HttpsURLConnection

object ResourceSources {
    const val REPO = "caomei3323886539-dev/aiyer-character-editor"
    const val PAGES_ORIGIN = "https://caomei3323886539-dev.github.io/aiyer-character-editor"
    val bases = listOf(
        "$PAGES_ORIGIN/resource-updates",
        "https://fastly.jsdelivr.net/gh/$REPO@main/resource-updates",
        "https://cdn.jsdelivr.net/gh/$REPO@main/resource-updates",
        "https://raw.githubusercontent.com/$REPO/main/resource-updates"
    )

    fun releaseMirrors(officialUrl: String): List<String> {
        require(isHttps(officialUrl)) { "仅允许 HTTPS 官方地址" }
        return listOf(
            "https://gh-proxy.com/$officialUrl",
            "https://ghfast.top/$officialUrl",
            officialUrl
        )
    }

    fun rawMirrors(ref: String, repoRelPath: String): List<String> {
        require(ref.matches(Regex("[A-Za-z0-9._/-]+"))) { "无效的资源引用" }
        val path = repoRelPath.trimStart('/')
        require(path.isNotEmpty() && !path.contains("..") && path.none { it.isWhitespace() || it.isISOControl() }) { "无效的资源路径" }
        val mirrors = mutableListOf(
            "https://fastly.jsdelivr.net/gh/$REPO@$ref/$path",
            "https://cdn.jsdelivr.net/gh/$REPO@$ref/$path"
        )
        if (ref == "main") mirrors.add("$PAGES_ORIGIN/$path")
        mirrors.add("https://raw.githubusercontent.com/$REPO/$ref/$path")
        return mirrors
    }

    fun openHttps(
        url: String,
        network: Network?,
        connectMs: Int = 6000,
        readMs: Int = 15000,
        followRedirects: Boolean = true,
        prepare: (HttpsURLConnection) -> Unit = {}
    ): HttpsURLConnection {
        require(isHttps(url)) { "仅允许 HTTPS" }
        val connection = configure(openConnection(url, network), connectMs, readMs, prepare)
        if (!followRedirects) return connection
        return followHttpsRedirects(connection, network, connectMs, readMs, prepare)
    }

    fun downloadFirst(urls: List<String>, readMs: Int = 20000, consume: (java.io.InputStream) -> Unit) {
        var last: Exception? = null
        for (url in urls) {
            val connection = try {
                openHttps(url, null, readMs = readMs)
            } catch (e: Exception) {
                last = e
                continue
            }
            try {
                if (connection.responseCode != 200) {
                    last = IOException("HTTP " + connection.responseCode)
                    continue
                }
                consume(connection.inputStream)
                return
            } catch (e: Exception) {
                last = e
            } finally {
                connection.disconnect()
            }
        }
        throw (last ?: IOException("下载失败"))
    }

    fun isHttps(url: String): Boolean = try {
        val parsed = URL(url)
        parsed.protocol.equals("https", ignoreCase = true) && !parsed.host.isNullOrBlank() && parsed.userInfo == null
    } catch (_: Exception) {
        false
    }

    private fun openConnection(url: String, network: Network?): HttpsURLConnection {
        val parsed = URL(url)
        val raw = if (network != null) network.openConnection(parsed) else parsed.openConnection()
        return raw as? HttpsURLConnection ?: throw IOException("仅允许 HTTPS 连接")
    }

    private fun configure(
        connection: HttpsURLConnection,
        connectMs: Int,
        readMs: Int,
        prepare: (HttpsURLConnection) -> Unit
    ): HttpsURLConnection {
        connection.connectTimeout = connectMs
        connection.readTimeout = readMs
        connection.instanceFollowRedirects = false
        connection.useCaches = false
        prepare(connection)
        return connection
    }

    private fun followHttpsRedirects(
        first: HttpsURLConnection,
        network: Network?,
        connectMs: Int,
        readMs: Int,
        prepare: (HttpsURLConnection) -> Unit
    ): HttpsURLConnection {
        var current = first
        var hops = 0
        while (true) {
            val code = try {
                current.responseCode
            } catch (e: Exception) {
                current.disconnect()
                throw e
            }
            if (code !in REDIRECTS) {
                require(current.url.protocol.equals("https", ignoreCase = true)) { "拒绝非 HTTPS 连接" }
                return current
            }
            val location = current.getHeaderField("Location")
            val next = try {
                URL(current.url, location ?: "").toString()
            } catch (_: Exception) {
                current.disconnect()
                throw IOException("无效的重定向地址")
            }
            current.disconnect()
            if (!isHttps(next)) throw IOException("拒绝非 HTTPS 重定向")
            hops++
            if (hops > 5) throw IOException("重定向次数过多")
            current = configure(openConnection(next, network), connectMs, readMs, prepare)
        }
    }

    private val REDIRECTS = setOf(301, 302, 303, 307, 308)
}

internal class ManifestNotFoundException : java.io.FileNotFoundException("暂无资源更新清单")

internal enum class ResourceCheckDecision { USE_MANIFEST, NO_MANIFEST, NETWORK_ERROR }

internal fun resolveCheckOutcome(bestManifest: Any?, notFoundCount: Int, networkErrors: Int): ResourceCheckDecision {
    if (bestManifest != null) return ResourceCheckDecision.USE_MANIFEST
    if (notFoundCount > 0) return ResourceCheckDecision.NO_MANIFEST
    return ResourceCheckDecision.NETWORK_ERROR
}
