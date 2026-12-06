package com.aiyer.astralarchive
import org.json.JSONObject
object ResourceData {
    private val races=setOf("龙族","神族","魔族","天翼族","精灵族","兽族","人类族")
    fun validate(raw:ByteArray){
        require(raw.size in 1..32768)
        val j=JSONObject(String(raw,Charsets.UTF_8))
        require(j.keys().asSequence().toSet()==setOf("schema","templates")&&j.get("schema")==1)
        val a=j.getJSONArray("templates");require(a.length()==races.size)
        val seen=mutableSetOf<String>()
        for(i in 0 until a.length()){
            val t=a.getJSONObject(i)
            require(t.keys().asSequence().toSet()==setOf("race","name","effect"))
            val r=t.get("race");require(r is String&&r in races&&seen.add(r))
            for(k in listOf("name","effect")){
                val s=t.get(k);require(s is String&&s.isNotBlank()&&s.length<=if(k=="name")80 else 2000)
                require(s.none{it<' '||it=='<'||it=='>'})
            }
        }
    }
}
