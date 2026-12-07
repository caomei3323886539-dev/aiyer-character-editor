package com.aiyer.astralarchive
/** Non-executable bitmap/audio only. Never trust remote paths. */
object ResourcePolicy {
    const val MIN_ENGINE_CODE = 131L
    val directories = setOf("astral-crystal","audio","contract-box-v1","data-management-v1","terminal-idle", "resource-center-v1","weapon-roster-v1","backpack-v1","character-roster-v1","character","character-selector-v1","currency","elements","icons","interaction","landscape","loading-v1","lobby-topbar","mailbox-v1","navigation","progress","settings","settings-v3","settings-v4","skill-icons","terminal","terminal-v2","terminal-v3","transition-hd","transition-v1","transition-v6","world-v1")
    private val legacy = setOf("landscape","audio","interaction","terminal")
    const val DATA_PATH="assets/astral-race-talents.json"
    private val elementPaths=setOf("火","水","风","雷","冰","草","地","光","暗","空数").map{"assets/elements/$it.webp"}.toSet()
    private val rootImages = setOf("1.webp","2.webp","3.webp","4.webp")
    private val image = setOf("png","jpg","jpeg","webp")
    private val audio = setOf("mp3","ogg","wav","m4a")
    private val syntax = Regex("assets/[A-Za-z0-9_./-]+")
    fun roots(code:Long):Set<String> = if(code>=MIN_ENGINE_CODE) directories else legacy
    fun valid(path:String,code:Long):Boolean {
        if(code>=MIN_ENGINE_CODE&&(path==DATA_PATH||path in elementPaths))return true
        if(!syntax.matches(path))return false
        val parts=path.split('/')
        if(parts.any{it.isEmpty()||it=="."||it==".."})return false
        if(parts.size==2)return code>=MIN_ENGINE_CODE&&parts[1] in rootImages
        val folder=parts[1]
        if(folder !in roots(code))return false
        val name=parts.last()
        if(!name.contains('.'))return false
        if(code>=MIN_ENGINE_CODE&&(name.startsWith("file_000")||name=="astral-nav-v021-redrawn.png"||path=="assets/audio/sfx/Astral_V7_Comparison.wav"||path.startsWith("assets/interaction/data-flow-v3/")||path.startsWith("assets/interaction/data-flow-v4/")))return false
        if(code>=MIN_ENGINE_CODE&&path=="assets/transition-v6/manifest.json")return true
        val ext=name.substringAfterLast('.').lowercase(java.util.Locale.ROOT)
        return ext in image || (code>=90&&folder=="audio"&&ext in audio)
    }
}
