package com.aiyer.astralarchive
/** Audio subset is staged only; the signed generation is the activation unit. */
object ResourceAudio {
    fun isAudio(path:String):Boolean=path.startsWith("assets/audio/")&&path.substringAfterLast('.').lowercase(java.util.Locale.ROOT) in setOf("mp3","ogg","wav","m4a")
}
