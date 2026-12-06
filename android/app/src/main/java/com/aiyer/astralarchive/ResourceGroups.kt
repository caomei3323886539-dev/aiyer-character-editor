package com.aiyer.astralarchive
import org.json.JSONObject
import java.io.InputStream
import android.graphics.BitmapFactory

/** A signed generation may replace the complete Hexa pack, never individual pieces. */
object ResourceGroups {
    const val BASE="assets/transition-v6/"
    const val CONFIG=BASE+"manifest.json"
    private data class Spec(val w:Int,val h:Int,val alpha:Boolean)
    private val specs=mapOf("hex-panel.png" to Spec(1280,1108,true),"hex-core.png" to Spec(1024,886,true),"ring-segments.png" to Spec(2048,2048,true),"side-mark.png" to Spec(768,144,true),"light-band.png" to Spec(1536,1536,true),"background.png" to Spec(3072,1416,false))
    val paths=specs.keys.map{BASE+it}.toSet()+CONFIG
    fun validateIndex(entries:Map<String,ResourceDiscovery.Entry>,code:Long){
        val group=entries.keys.filter{it.startsWith(BASE)}.toSet()
        if(code>=ResourcePolicy.MIN_ENGINE_CODE&&group.isNotEmpty())require(group==paths){"六棱资源组不完整"}
        require(entries.values.groupBy{it.sha256}.values.all{g->g.map{it.size}.distinct().size==1}){"相同摘要的资源长度冲突"}
    }
    fun uniqueDownloads(entries:List<ResourceDiscovery.Entry>)=entries.distinctBy{it.sha256}
    fun validatePayload(entries:Map<String,ResourceDiscovery.Entry>,code:Long,open:(String)->InputStream){
        validateIndex(entries,code)
        if(code>=ResourcePolicy.MIN_ENGINE_CODE&&ResourcePolicy.DATA_PATH in entries){require(entries.getValue(ResourcePolicy.DATA_PATH).size<=32768);ResourceData.validate(open(ResourcePolicy.DATA_PATH).use{it.readBytes()})}
        if(code<ResourcePolicy.MIN_ENGINE_CODE||CONFIG !in entries)return
        require(entries.getValue(CONFIG).size<=16384)
        val raw=open(CONFIG).use{it.readBytes()}
        require(raw.size<=16384)
        val j=JSONObject(String(raw,Charsets.UTF_8))
        require(j.keys().asSequence().toSet()==setOf("schema","style","enabled","files"))
        require(j.get("schema")==1&&j.get("enabled")==true&&j.get("style")=="Astral Hexa V6.0")
        val files=j.getJSONArray("files");require(files.length()==specs.size)
        val seen=mutableSetOf<String>()
        for(i in 0 until files.length()){
            val f=files.getJSONObject(i)
            require(f.keys().asSequence().toSet()==setOf("name","width","height","alpha","sha256"))
            val n=f.getString("name");val s=specs.getValue(n);require(seen.add(n))
            require(f.get("width")==s.w&&f.get("height")==s.h&&f.get("alpha")==s.alpha)
            require(f.getString("sha256")==entries.getValue(BASE+n).sha256)
            val header=open(BASE+n).use{stream->java.io.DataInputStream(stream).use{d->ByteArray(29).also{d.readFully(it)}}}
            require(header.copyOfRange(0,8).contentEquals(byteArrayOf(-119,80,78,71,13,10,26,10)))
            val buf=java.nio.ByteBuffer.wrap(header)
            require(buf.getInt(8)==13&&String(header,12,4,Charsets.US_ASCII)=="IHDR"&&buf.getInt(16)==s.w&&buf.getInt(20)==s.h&&header[24].toInt()==8&&header[25].toInt()==if(s.alpha)6 else 2)
            val options=BitmapFactory.Options().apply{inJustDecodeBounds=true}
            open(BASE+n).use{BitmapFactory.decodeStream(it,null,options)}
            require(options.outWidth==s.w&&options.outHeight==s.h&&options.outMimeType=="image/png")
        }
    }
}
