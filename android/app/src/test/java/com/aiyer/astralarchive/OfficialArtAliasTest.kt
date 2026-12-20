package com.aiyer.astralarchive

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OfficialArtAliasTest {
    @Test
    fun r2PortraitPathsResolveToPackagedR1Art() {
        assertEquals(
            "assets/character/official/CHR-900001/r1/portrait.png",
            OfficialArtAlias.packagedPath("assets/character/official/CHR-900001/r2/portrait.png")
        )
        assertEquals(
            "assets/character/official/CHR-900001/r1/avatar.png",
            OfficialArtAlias.packagedPath("assets/character/official/CHR-900001/r2/avatar.png")
        )
        assertEquals(
            "assets/character/official/CHR-900001/r1/battle-portrait.png",
            OfficialArtAlias.packagedPath("assets/character/official/CHR-900001/r2/battle-portrait.png")
        )
    }

    @Test
    fun unrelatedPathsStayUnchanged() {
        assertEquals(
            "assets/character/official/CHR-900001/r1/portrait.png",
            OfficialArtAlias.packagedPath("assets/character/official/CHR-900001/r1/portrait.png")
        )
        assertEquals(
            "assets/character/official/CHR-900002/r1/portrait.png",
            OfficialArtAlias.packagedPath("assets/character/official/CHR-900002/r1/portrait.png")
        )
        assertNull(OfficialArtAlias.packagedPath(null))
    }

    @Test
    fun localInventoryPublishesR2AliasesFromR1Digests() {
        val portrait = ResourceDiscovery.Entry(
            "assets/character/official/CHR-900001/r1/portrait.png",
            12L,
            "a".repeat(64)
        )
        val aliases = OfficialArtAlias.aliasesFor(mapOf(portrait.path to portrait))
        assertEquals(1, aliases.size)
        val alias = aliases.getValue("assets/character/official/CHR-900001/r2/portrait.png")
        assertEquals(portrait.size, alias.size)
        assertEquals(portrait.sha256, alias.sha256)
        assertTrue(OfficialArtAlias.aliasesFor(aliases).isEmpty())
    }
}
