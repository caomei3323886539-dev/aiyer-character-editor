package com.aiyer.astralarchive

/** CHR-900001 r2 ships as an alias of byte-identical r1 art inside the APK. */
object OfficialArtAlias {
    const val R1 = "assets/character/official/CHR-900001/r1/"
    const val R2 = "assets/character/official/CHR-900001/r2/"
    val names = setOf("avatar.png", "portrait.png", "battle-portrait.png")

    fun packagedPath(path: String?): String? {
        if (path == null || !path.startsWith(R2)) return path
        val name = path.removePrefix(R2)
        return if (name in names) R1 + name else path
    }

    fun aliasesFor(local: Map<String, ResourceDiscovery.Entry>): Map<String, ResourceDiscovery.Entry> {
        val extra = linkedMapOf<String, ResourceDiscovery.Entry>()
        for (name in names) {
            val source = local[R1 + name] ?: continue
            val alias = R2 + name
            if (alias !in local) extra[alias] = source.copy(path = alias)
        }
        return extra
    }
}
