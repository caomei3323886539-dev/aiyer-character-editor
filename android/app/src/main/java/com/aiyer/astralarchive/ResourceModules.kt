package com.aiyer.astralarchive
import org.json.JSONObject
import java.security.MessageDigest
object ResourceModules {
    private val groups=mapOf(
      "art" to setOf("landscape"),
      "ui" to setOf("astral-crystal","contract-box-v1","data-management-v1","terminal-idle", "resource-center-v1","weapon-roster-v1","backpack-v1","character-roster-v1","character","character-selector-v1","currency","icons","lobby-topbar","mailbox-v1","navigation","progress","settings","settings-v3","settings-v4","terminal","terminal-v2","terminal-v3"),
      "motion" to setOf("interaction","loading-v1","transition-v1","transition-v6","transition-hd"),
      "audio" to setOf("audio"),"element" to setOf("elements","skill-icons"),"world" to setOf("world-v1"),
      "config" to emptySet<String>(),"data" to emptySet<String>())
    fun category(path:String):String {
        if(path.endsWith(".json"))return if(path==ResourceGroups.CONFIG)"config" else "data"
        val parts=path.split('/')
        if(parts.size==2)return "element"
        return groups.entries.first{parts[1] in it.value}.key
    }
    fun validate(j:JSONObject,entries:Collection<ResourceDiscovery.Entry>,code:Long){
        if(code<ResourcePolicy.MIN_ENGINE_CODE)return
        val modules=j.getJSONObject("modules")
        require(modules.keys().asSequence().toSet()==groups.keys)
        for(k in groups.keys){
            val rows=entries.filter{category(it.path)==k}.sortedBy{it.path}
            val raw=rows.joinToString(""){it.path+"\t"+it.size+"\t"+it.sha256+"\n"}
            val hash=MessageDigest.getInstance("SHA-256").digest(raw.toByteArray(Charsets.UTF_8)).joinToString(""){"%02x".format(it.toInt() and 255)}
            val m=modules.getJSONObject(k)
            require(m.keys().asSequence().toSet()==setOf("sha256","count","size","version"))
            require(m.getString("sha256")==hash&&m.getInt("count")==rows.size&&m.getLong("size")==rows.sumOf{it.size})
            require(m.getLong("version") in 1L..j.getLong("resourceVersion"))
        }
    }
}
