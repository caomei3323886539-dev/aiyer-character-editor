package com.aiyer.astralarchive

import android.content.Context
import org.json.JSONObject
import org.json.JSONArray
import java.security.MessageDigest

class ResourceDiscovery(private val context: Context) {
    private val policyCode=context.packageManager.getPackageInfo(context.packageName,0).longVersionCode
    private val hashPattern = Regex("[0-9a-f]{64}")
    data class Entry(val path:String,val size:Long,val sha256:String)
    private fun valid(path:String)=ResourcePolicy.valid(path,policyCode)
    private fun digest(path:String):Entry {
        val md=MessageDigest.getInstance("SHA-256")
        var size=0L
        context.assets.open(path).use { input ->
            val buf=ByteArray(65536)
            while(true){val n=input.read(buf);if(n<0)break;md.update(buf,0,n);size+=n}
        }
        return Entry(path,size,md.digest().joinToString(""){"%02x".format(it.toInt() and 255)})
    }
    private fun walk(path:String,out:MutableMap<String,Entry>) {
        val children=context.assets.list(path) ?: return
        if(children.isEmpty()){if(valid(path))out[path]=digest(path);return}
        for(child in children)walk("$path/$child",out)
    }
    fun local():Map<String,Entry> {
        val out=linkedMapOf<String,Entry>()
        for(dir in ResourcePolicy.roots(policyCode))walk("assets/$dir",out)
        if(policyCode>=ResourcePolicy.MIN_ENGINE_CODE)for(name in context.assets.list("assets")?:emptyArray<String>()){val path="assets/$name";if(valid(path))out[path]=digest(path)}
        out.putAll(OfficialArtAlias.aliasesFor(out))
        return out
    }
    fun fetchPreview():JSONObject {
        val code=context.packageManager.getPackageInfo(context.packageName,0).longVersionCode
        var last:Exception?=null
        for(base in ResourceSources.bases){
            val connection=try{ResourceSources.openHttps("$base/$code/manifest.json",null)}catch(e:Exception){last=e;continue}
            try {
                if(connection.responseCode==404){last=IllegalStateException("暂无可用资源清单");continue}
                if(connection.responseCode!=200){last=IllegalStateException("资源清单暂不可用 (HTTP "+connection.responseCode+")");continue}
                val out=java.io.ByteArrayOutputStream()
                connection.inputStream.use { input ->
                    val buf=ByteArray(8192)
                    while(true){val n=input.read(buf);if(n<0)break;require(out.size()+n<=2_000_000){"资源清单过大"};out.write(buf,0,n)}
                }
                return compare(out.toString("UTF-8"))
            } catch(e:Exception){last=e}
            finally { connection.disconnect() }
        }
        throw (last?:IllegalStateException("暂无可用资源清单"))
    }
    // Preview only: remote manifests are not trusted for installation.
    fun compare(raw:String):JSONObject {
        require(raw.length<=2_000_000){"资源清单过大"}
        val manifest=JSONObject(raw)
        require(manifest.getInt("schema")==1){"不支持的资源清单格式"}
        val code=context.packageManager.getPackageInfo(context.packageName,0).longVersionCode
        require(manifest.getLong("clientVersionCode")==code){"资源清单与客户端版本不兼容"}
        val resourceVersion=manifest.getLong("resourceVersion")
        require(resourceVersion>=1){"资源版本无效"}
        val files=manifest.getJSONArray("files")
        require(files.length() in 1..10000){"资源数量无效"}
        val remote=linkedMapOf<String,Entry>()
        for(i in 0 until files.length()){
            val item=files.getJSONObject(i)
            val path=item.getString("path");val size=item.getLong("size");val sha=item.getString("sha256")
            require(valid(path)&&size in 1..100_000_000&&hashPattern.matches(sha)&&!remote.containsKey(path)){"资源记录无效"}
            remote[path]=Entry(path,size,sha)
        }
        val local=local()
        val changed=JSONArray();val removed=JSONArray();var bytes=0L;var unchanged=0
        for((path,entry) in remote){
            if(local[path]==entry){unchanged++;continue}
            bytes+=entry.size
            changed.put(JSONObject().put("path",path).put("size",entry.size).put("sha256",entry.sha256).put("type",if(local.containsKey(path))"changed" else "new"))
        }
        for(path in local.keys-remote.keys)removed.put(path)
        return JSONObject().put("clientVersionCode",code).put("resourceVersion",resourceVersion).put("unchanged",unchanged).put("downloadBytes",bytes).put("changed",changed).put("removed",removed).put("previewOnly",true)
    }
}
