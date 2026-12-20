package com.aiyer.astralarchive

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ResourceSourcesTest {
    @Test
    fun basesPreferChinaFriendlyHttpsRoutesAndKeepOfficialFallback() {
        val bases = ResourceSources.bases
        assertEquals(4, bases.size)
        assertTrue(bases.all { ResourceSources.isHttps(it) && it.endsWith("/resource-updates") })
        assertEquals("https://caomei3323886539-dev.github.io/aiyer-character-editor/resource-updates", bases[0])
        assertEquals("https://fastly.jsdelivr.net/gh/caomei3323886539-dev/aiyer-character-editor@main/resource-updates", bases[1])
        assertEquals("https://cdn.jsdelivr.net/gh/caomei3323886539-dev/aiyer-character-editor@main/resource-updates", bases[2])
        assertEquals("https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/main/resource-updates", bases[3])
        assertTrue(bases.indexOfFirst { it.contains("github.io") || it.contains("jsdelivr.net") } < bases.indexOfFirst { it.contains("raw.githubusercontent.com") })
    }

    @Test
    fun releaseMirrorsKeepOfficialOriginAsFallback() {
        val official = "https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/latest/download/update.json"
        val mirrors = ResourceSources.releaseMirrors(official)
        assertTrue(mirrors.size >= 3)
        assertTrue(mirrors.all { ResourceSources.isHttps(it) })
        assertTrue(mirrors[0].startsWith("https://gh-proxy.com/"))
        assertTrue(mirrors[1].startsWith("https://ghfast.top/"))
        assertEquals(official, mirrors.last())
        assertTrue(mirrors.dropLast(1).all { it.contains(official) })
        val apk = "https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/download/android-v0.17.62/AstralArchive.apk"
        val apkMirrors = ResourceSources.releaseMirrors(apk)
        assertEquals(apk, apkMirrors.last())
        assertTrue(apkMirrors.all { ResourceSources.isHttps(it) })
    }

    @Test
    fun rawMirrorsPreferJsDelivrAndKeepGithubFallback() {
        val pinned = ResourceSources.rawMirrors(
            "16e62ed3356ff97c83d33ae6fbc21357668a7525",
            "resource-updates/memorial/CHR-900001/v3/NightLamp.aml"
        )
        assertTrue(pinned.all { ResourceSources.isHttps(it) })
        assertTrue(pinned[0].startsWith("https://fastly.jsdelivr.net/"))
        assertTrue(pinned[1].startsWith("https://cdn.jsdelivr.net/"))
        assertTrue(pinned.none { it.contains("github.io") })
        assertEquals(
            "https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/16e62ed3356ff97c83d33ae6fbc21357668a7525/resource-updates/memorial/CHR-900001/v3/NightLamp.aml",
            pinned.last()
        )

        val main = ResourceSources.rawMirrors("main", "assets/audio/Everblue.mp3")
        assertTrue(main.all { ResourceSources.isHttps(it) })
        assertTrue(main[0].contains("fastly.jsdelivr.net"))
        assertTrue(main[1].contains("cdn.jsdelivr.net"))
        assertTrue(main.any { it.startsWith("https://caomei3323886539-dev.github.io/aiyer-character-editor/") })
        assertEquals(
            "https://raw.githubusercontent.com/caomei3323886539-dev/aiyer-character-editor/main/assets/audio/Everblue.mp3",
            main.last()
        )
        assertTrue(main.indexOfFirst { it.contains("jsdelivr.net") || it.contains("github.io") } < main.indexOfLast { it.contains("raw.githubusercontent.com") })
    }
}
