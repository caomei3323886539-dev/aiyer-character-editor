package com.aiyer.astralarchive
/** Audio has an independent verified snapshot; other modules remain atomic. */
object ResourceAudio {
    fun isAudio(path:String):Boolean=path.startsWith("assets/audio/")&&path.substringAfterLast('.').lowercase(java.util.Locale.ROOT) in setOf("mp3","ogg","wav","m4a")
}
