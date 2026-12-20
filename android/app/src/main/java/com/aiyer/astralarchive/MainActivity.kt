package com.aiyer.astralarchive

import android.os.Bundle
import android.os.Build
import android.os.SystemClock
import android.view.Gravity
import android.view.Window
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.util.Log
import android.webkit.*
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private var retryOverlay: View? = null
    private val rendererCrashes = mutableListOf<Long>()
    private var pageReady = false
    private var appForeground=false
    private val iceBlue = Color.parseColor("#D7EAF8")
    private var pendingNativeConfirm: (() -> Unit)? = null
    private var nativeConfirmSeq = 0
    private val updater by lazy { AstralUpdate(this) { data -> if (::web.isInitialized) web.evaluateJavascript("window.AstralUpdateUI?.receive("+data.toString()+")", null) } }
    private val resourcePreviewBusy=java.util.concurrent.atomic.AtomicBoolean(false)
    private val resourceUpdater by lazy { ResourceUpdate(applicationContext){data->runOnUiThread{if(!isFinishing&&!isDestroyed&&::web.isInitialized)web.evaluateJavascript("window.AstralUpdateUI?.resourceEvent("+data.toString()+")",null)}} }
    @Volatile private var mediaSnapshot:Map<String,java.io.File> = emptyMap()
    private var pendingDownload: (() -> Unit)? = null
    private fun confirmDownload(packLabel:String?=null,action: () -> Unit) {
        val cm=getSystemService(android.net.ConnectivityManager::class.java)
        val caps=cm.activeNetwork?.let{cm.getNetworkCapabilities(it)}
        val internet=caps?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET)==true
        val wifi=caps?.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI)==true
        val cellular=caps?.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR)==true
        val unmetered=caps?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_NOT_METERED)==true
        val vpn=caps?.hasTransport(android.net.NetworkCapabilities.TRANSPORT_VPN)==true
        val kind=when {
            !internet -> "offline"
            wifi && !cellular && unmetered -> "direct"
            wifi && !cellular -> "meteredWifi"
            vpn && !cellular && unmetered -> "direct"
            !cellular && unmetered -> "direct"
            else -> "mobile"
        }
        if(packLabel!=null){
            if(isFinishing || isDestroyed)return
            if(kind=="direct"){
                android.widget.Toast.makeText(this,"正在准备下载："+packLabel,android.widget.Toast.LENGTH_SHORT).show()
                action()
                return
            }
            if(kind=="offline"){
                confirmInGame("网络不可用","无法下载"+packLabel+"，请检查网络或使用本地导入。","知道了",notice=true){}
            }else{
                confirmInGame(if(kind=="meteredWifi")"计费 Wi-Fi 使用提醒" else "移动数据使用提醒","继续下载"+packLabel+"可能产生流量费用。","继续下载"){action()}
            }
            return
        }
        pendingDownload=null
        if(kind=="direct"){action();return}
        if(kind!="offline")pendingDownload=action
        if(::web.isInitialized)web.evaluateJavascript("window.AstralUpdateUI?.networkNotice("+org.json.JSONObject.quote(kind)+")",null)
    }
    private val announcementConfig by lazy { AnnouncementConfig(applicationContext) }
    private val titlePack by lazy { TitlePack(applicationContext) }
    private val musicPack by lazy { TitlePack(applicationContext,true) }
    private val recruitPack by lazy { RecruitPack(applicationContext) }
    private val memorialPack by lazy { MemorialPack(applicationContext) }
    private val portraitPack by lazy { PortraitPack(applicationContext) }
    inner class UpdateBridge {
        @JavascriptInterface fun portraitPackStatus():String = portraitPack.status
        @JavascriptInterface fun portraitPackDownload(){runOnUiThread{confirmDownload("官方角色高清立绘") { portraitPack.start() }}}
        @JavascriptInterface fun portraitPackImport(){runOnUiThread{
            try {startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply{
                addCategory(Intent.CATEGORY_OPENABLE);type="*/*"
            },129)}catch(_:Exception){android.widget.Toast.makeText(this@MainActivity,"无法打开文件选择器",0).show()}
        }}
        @JavascriptInterface fun portraitPackClear(){runOnUiThread{
            confirmInGame("清理斯蕾缇娅高清立绘？","保留内置看板、个人立绘和角色档案。","清理"){portraitPack.start(clear=true)}
        }}
        @JavascriptInterface fun nativeConfirmResult(id:Int, approved:Boolean){runOnUiThread{
            if(id!=nativeConfirmSeq)return@runOnUiThread
            val action=pendingNativeConfirm
            pendingNativeConfirm=null
            if(approved)action?.invoke()
        }}

        @JavascriptInterface fun memorialPackStatus():String = memorialPack.status
        @JavascriptInterface fun memorialPackDownload(){runOnUiThread{confirmDownload("记忆大厅《夜航灯下》静态版（0.20 MB）") { memorialPack.start() }}}
        @JavascriptInterface fun memorialPackImport(){runOnUiThread{
            try {startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply{
                addCategory(Intent.CATEGORY_OPENABLE);type="*/*"
            },134)}catch(_:Exception){android.widget.Toast.makeText(this@MainActivity,"无法打开文件选择器",0).show()}
        }}
        @JavascriptInterface fun memorialPackClear(){runOnUiThread{
            confirmInGame("清理斯蕾缇娅记忆大厅？","仅删除静态插画，保留角色档案。","清理"){memorialPack.start(clear=true)}
        }}

        @JavascriptInterface fun recruitPackStatus():String = recruitPack.status
        @JavascriptInterface fun recruitPackDownload(){runOnUiThread{confirmDownload("高清招募资源（4.83 MB）") { recruitPack.start() }}}
        @JavascriptInterface fun recruitPackImport(){runOnUiThread{
            try {startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply{
                addCategory(Intent.CATEGORY_OPENABLE);type="*/*"
            },135)}catch(_:Exception){android.widget.Toast.makeText(this@MainActivity,"无法打开文件选择器",0).show()}
        }}
        @JavascriptInterface fun recruitPackClear(){runOnUiThread{
            confirmInGame("清理招募高清资源？","恢复内置预览图，不影响角色档案。","清理"){recruitPack.start(clear=true)}
        }}

        @JavascriptInterface fun musicPackStatus():String = musicPack.status + if(mediaSnapshot.keys.any{it=="assets/audio/Everblue.mp3"||it=="assets/audio/Little_by_Little.mp3"}) " · 已有签名更新优先" else ""
        @JavascriptInterface fun musicPackDownload(){runOnUiThread{confirmDownload("音乐资源") { musicPack.start() }}}
        @JavascriptInterface fun musicPackImport(){runOnUiThread{
            try {startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply{
                addCategory(Intent.CATEGORY_OPENABLE);type="*/*"
            },128)}catch(_:Exception){android.widget.Toast.makeText(this@MainActivity,"无法打开文件选择器",0).show()}
        }}
        @JavascriptInterface fun musicPackClear(){runOnUiThread{
            confirmInGame("清理音乐原曲包？","保留内置音乐、签名更新和角色档案。","清理"){musicPack.start(clear=true)}
        }}

        @JavascriptInterface fun titlePackStatus():String = titlePack.status
        @JavascriptInterface fun titlePackDownload(){runOnUiThread{confirmDownload("高清标题资源") { titlePack.start() }}}
        @JavascriptInterface fun titlePackImport(){runOnUiThread{
            try {startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply{
                addCategory(Intent.CATEGORY_OPENABLE);type="*/*"
            },127)}catch(_:Exception){android.widget.Toast.makeText(this@MainActivity,"无法打开文件选择器",0).show()}
        }}
        @JavascriptInterface fun titlePackClear(){runOnUiThread{
            confirmInGame("清理高清标题原画？","保留内置轮播和角色档案。","清理"){titlePack.start(clear=true)}
        }}
        @JavascriptInterface fun clearUpdatePreviewCache(){
            runOnUiThread{
                if(!isFinishing&&!isDestroyed)confirmInGame("清理网页临时缓存","仅清理 WebView 内存缓存。人物档案、公告、资源版本及断点下载文件均保留。","清理"){
                    if(::web.isInitialized)web.clearCache(false)
                    android.widget.Toast.makeText(this@MainActivity,"已请求清理内存缓存",android.widget.Toast.LENGTH_SHORT).show()
                }
            }
        }
        @JavascriptInterface fun updateStorage(){
            Thread{
                fun bytes(file:java.io.File):Long = if(file.isFile)file.length() else file.listFiles()?.sumOf{bytes(it)}?:0L
                val code=packageManager.getPackageInfo(packageName,0).longVersionCode
                val media=java.io.File(filesDir,"astral-media")
                val pointer=try{org.json.JSONObject(String(android.util.AtomicFile(java.io.File(media,"$code/active.json")).readFully(),Charsets.UTF_8))}catch(e:Exception){null}
                val data=org.json.JSONObject()
                    .put("resourceVersion",pointer?.optLong("active",0)?:0L)
                    .put("previousVersion",pointer?.optLong("previous",0)?:0L)
                    .put("mediaBytes",bytes(media))
                    .put("resourceStagingBytes",bytes(java.io.File(cacheDir,"astral-resource-staging")))
                    .put("apkBytes",bytes(java.io.File(cacheDir,"updates")))
                    .put("announcementBytes",bytes(java.io.File(filesDir,"astral-announcements.json")))
                    .put("freeBytes",filesDir.usableSpace)
                    .put("resourceIndex",try{ResourceIntegrity(applicationContext).savedIndex()}catch(e:Exception){org.json.JSONObject().put("error","资源索引校验失败")})
                runOnUiThread{if(!isFinishing&&!isDestroyed&&::web.isInitialized)
                    web.evaluateJavascript("window.AstralUpdateUI?.storageResult("+data.toString()+")",null)}
            }.start()
        }
        @JavascriptInterface fun refreshAnnouncements(){
            announcementConfig.refresh(status={status->runOnUiThread{
                if(!isFinishing&&!isDestroyed&&::web.isInitialized)
                    web.evaluateJavascript("window.AstralUpdateUI?.announcementStatus("+org.json.JSONObject.quote(status)+")",null)
            }}){data->
                if(data!=null)runOnUiThread{
                    if(!isFinishing&&!isDestroyed&&::web.isInitialized)
                        web.evaluateJavascript("window.AstralUpdateUI?.announcementConfig(JSON.parse("+org.json.JSONObject.quote(data.toString())+"))",null)
                }
            }
        }
        @JavascriptInterface fun importApk(){runOnUiThread{try{startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply{addCategory(Intent.CATEGORY_OPENABLE);type="*/*"},102)}catch(e:Exception){android.widget.Toast.makeText(this@MainActivity,"无法打开文件选择器",android.widget.Toast.LENGTH_LONG).show()}}}
        @JavascriptInterface fun shareApk(){runOnUiThread{updater.shareApk()}}
        @JavascriptInterface fun networkDecision(approved:Boolean){runOnUiThread{val action=pendingDownload;pendingDownload=null;if(approved)action?.invoke()}}
        @JavascriptInterface fun resourceCheck(){resourceUpdater.check()}
        @JavascriptInterface fun resourceAccept(){runOnUiThread{confirmDownload{resourceUpdater.accept()}}}
        @JavascriptInterface fun resourceAcceptAudio(){runOnUiThread{confirmDownload{resourceUpdater.accept(true)}}}
        @JavascriptInterface fun resourceCancel(){resourceUpdater.cancel()}
        @JavascriptInterface fun resourceDismiss(){resourceUpdater.dismiss()}
        @JavascriptInterface fun resourceReload(){Thread{mediaSnapshot=ResourceIntegrity(applicationContext).snapshot();runOnUiThread{if(!isFinishing&&!isDestroyed){web.clearCache(false);web.loadUrl("https://"+host+"/assets/android-landscape.html")}}}.start()}
        @JavascriptInterface fun resourcePreview() {
            if(!resourcePreviewBusy.compareAndSet(false,true))return
            Thread {
                val result=try { ResourceDiscovery(applicationContext).fetchPreview() }
                    catch(e:Exception){org.json.JSONObject().put("error",e.message ?: e.javaClass.simpleName)}
                runOnUiThread {
                    resourcePreviewBusy.set(false)
                    if(!isFinishing&&!isDestroyed&&::web.isInitialized)web.evaluateJavascript("window.AstralUpdateUI?.resourceResult("+result.toString()+")",null)
                }
            }.start()
        }
        @JavascriptInterface fun badgeDiagnostics() { runOnUiThread { UpdateBadge.diagnostics(this@MainActivity) } }
        @JavascriptInterface fun check() { runOnUiThread { updater.check(true) } }
        @JavascriptInterface fun discover(mode:String) { runOnUiThread { updater.check(true,mode) } }
        @JavascriptInterface fun autoCheck() { runOnUiThread { updater.check(false) } }
        @JavascriptInterface fun foregroundCheck() { runOnUiThread {
            if(appForeground && !isFinishing && !isDestroyed)updater.check(passive=true)
        } }
        @JavascriptInterface fun discardForegroundOffer(client:Boolean) { runOnUiThread {
            if(client)updater.discardPassiveOffer() else resourceUpdater.discardPassiveOffer()
        } }
        @JavascriptInterface fun foregroundResourceCheck() { runOnUiThread {
            if(appForeground && !isFinishing && !isDestroyed)resourceUpdater.check(passive=true)
        } }
        @JavascriptInterface fun cancel() { runOnUiThread { updater.cancel() } }
        @JavascriptInterface fun accept(mode:String) { runOnUiThread { confirmDownload{updater.accept(if(mode=="dual")"dual" else "system")} } }
        @JavascriptInterface fun dismiss() { runOnUiThread { updater.dismiss() } }
        @JavascriptInterface fun authorize() { runOnUiThread { updater.authorize() } }
    }
    private var chooser: ValueCallback<Array<Uri>>? = null
    private val host = "appassets.androidplatform.net"
    private lateinit var accountSessionVault: AccountSessionVault
    private val prefs by lazy { getSharedPreferences("display", MODE_PRIVATE) }
    private var frameCount = 0L
    private var slowCount = 0L
    private var totalNs = 0L
    private var maxNs = 0L
    private val metricsThread = android.os.HandlerThread("AstralFrameMetrics")
    private val metricsListener = Window.OnFrameMetricsAvailableListener { _, metrics, _ ->
        val ns = metrics.getMetric(android.view.FrameMetrics.TOTAL_DURATION)
        if (ns >= 0) synchronized(this) {
            frameCount++; totalNs += ns
            maxNs = maxOf(maxNs, ns)
            if (ns > 16666667L) slowCount++
        }
    }
    @Suppress("DEPRECATION")
    @Volatile private var availableRefreshRates: List<Int> = emptyList()
    private fun applyRefresh() {
        val target = prefs.getInt("hz", 0)
        val display = window.decorView.display ?: return
        val current = display.mode
        val modes = display.supportedModes.filter { it.physicalWidth == current.physicalWidth && it.physicalHeight == current.physicalHeight }
        val rates = listOf(60,90,120).filter { rate -> modes.any { kotlin.math.abs(it.refreshRate - rate) <= 1f } }
        availableRefreshRates = rates
        val selected = if (target in rates) modes.filter { kotlin.math.abs(it.refreshRate - target) <= 1f }.minByOrNull { kotlin.math.abs(it.refreshRate - target) } else null
        if (target != 0 && selected == null) prefs.edit().putInt("hz",0).apply()
        window.attributes = window.attributes.apply {
            preferredDisplayModeId = selected?.modeId ?: 0
            preferredRefreshRate = selected?.refreshRate ?: 0f
        }
    }
    inner class DeviceBridge {
        @JavascriptInterface fun openWorldLink(value: String) {
            if(value.length>2048 || value.any { it.isWhitespace() || it.isISOControl() }) return
            val uri=try { Uri.parse(value) } catch(e: Exception) { return }
            if(uri.scheme?.lowercase() !in listOf("http","https") || uri.host.isNullOrBlank() || uri.userInfo!=null) return
            runOnUiThread { try { startActivity(Intent(Intent.ACTION_VIEW,uri).addCategory(Intent.CATEGORY_BROWSABLE)) } catch(e: Exception) { android.widget.Toast.makeText(this@MainActivity,"无法打开外部链接",android.widget.Toast.LENGTH_SHORT).show() } }
        }
        @JavascriptInterface fun battery(): Int = (getSystemService(BATTERY_SERVICE) as android.os.BatteryManager).getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY)
    }
    inner class DisplayBridge {
        @JavascriptInterface fun mode(): Int = prefs.getInt("hz", 0)
        @JavascriptInterface fun supportedRates(): String = org.json.JSONArray(availableRefreshRates).toString()
        @JavascriptInterface fun setMode(hz: Int) {
            if (hz != 0 && hz !in availableRefreshRates) return
            prefs.edit().putInt("hz",hz).apply()
            runOnUiThread { applyRefresh() }
        }
        @JavascriptInterface fun stats(): String = synchronized(this@MainActivity) {
            val result = org.json.JSONObject().put("frames",frameCount).put("avg",if(frameCount>0) totalNs.toDouble()/frameCount/1000000 else 0.0).put("max",maxNs/1000000.0).put("over16",slowCount).toString()
            frameCount=0; totalNs=0; maxNs=0; slowCount=0
            result
        }
    }
    override fun onDestroy() {
        
        if (::accountSessionVault.isInitialized) accountSessionVault.close()
        destroyWebView()
        if (metricsThread.isAlive) window.removeOnFrameMetricsAvailableListener(metricsListener)
        metricsThread.quitSafely()
        super.onDestroy()
    }
    private fun immersive() {
        try {
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.apply {
                systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                hide(WindowInsets.Type.systemBars())
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION)
        }
        }
        catch (e: Exception) { Log.e("AstralArchive", "Immersive mode", e) }
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        UpdateBadge.channel(this)
        window.decorView.post { if(!isFinishing && !isDestroyed) UpdateBadge.requestPermissionOnce(this) }
        try {
        window.attributes = window.attributes.apply {
            layoutInDisplayCutoutMode = if (Build.VERSION.SDK_INT >= 30) WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS else WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
        } catch (e: Exception) { Log.e("AstralArchive", "Cutout", e) }
        try {
        accountSessionVault = AccountSessionVault(applicationContext, host)
        window.decorView.setBackgroundColor(iceBlue)
        root = FrameLayout(this)
        root.setBackgroundColor(iceBlue)
        setContentView(root)
        initWebView()
        metricsThread.start()
        window.addOnFrameMetricsAvailableListener(metricsListener, android.os.Handler(metricsThread.looper))
        web.post { applyRefresh() }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!::web.isInitialized) { finish(); return }
                web.evaluateJavascript("(window.nightDialog ? (window.nightDialog.close(),true) : false) || (window.AstralUpdateUI?.hasUpdateDialog() === true && window.AstralUpdateUI.back() === true) || window.AstralRecruit?.back() === true || window.AstralCatalogHost?.back() === true || window.AstralStamina?.back() === true || window.AstralWallet?.back() === true || window.AstralAccountUI?.back() === true || window.AstralMessage?.back() === true || window.AstralSelect?.back() === true || window.AstralUpdateUI?.back() === true || window.AstralTransition?.back() === true || window.AstralSettingsReturn?.back() === true || window.AstralTerminal?.back() === true || window.AstralWorld?.back() === true || window.AstralWeaponRoster?.back() === true || window.AstralContractBox?.back() === true") { handled -> if (handled != "true") { if (web.canGoBack()) web.goBack() else finish() } }
            }
        })
        Thread {
            portraitPack.scan()
            memorialPack.scan()
            recruitPack.scan()
            musicPack.scan()
            titlePack.scan()
            mediaSnapshot=ResourceIntegrity(applicationContext).snapshot()
            runOnUiThread { if(!isFinishing&&!isDestroyed && ::web.isInitialized && (state == null || web.restoreState(state) == null)) web.loadUrl("https://"+host+"/assets/android-landscape.html") }
        }.start()
        web.post { immersive() }
        } catch (e: Exception) {
            Log.e("AstralArchive", "Startup failed", e)
            setContentView(TextView(this).apply { text = "星界档案启动失败\n" + e.javaClass.name + "\n" + e.message; textSize = 18f; setPadding(32,32,32,32) })
        }
    }
    override fun onPause() { appForeground=false; if (::web.isInitialized) { web.evaluateJavascript("window.AstralUpdateUI?.appForeground(false); window.AstralTitleMusic?.pause()", null); web.onPause() }; super.onPause() }
    override fun onResume() { super.onResume(); appForeground=true; UpdateBadge.opened(this); updater.resume(); if (::web.isInitialized) { web.onResume(); web.post { immersive(); applyRefresh(); web.evaluateJavascript("window.AstralUpdateUI?.appForeground(true); if(!window.nightDialog)window.AstralTitleMusic?.resume()", null) } } }
    override fun onWindowFocusChanged(hasFocus: Boolean) { super.onWindowFocusChanged(hasFocus); if (hasFocus && ::web.isInitialized) web.post { immersive() } }
    override fun onSaveInstanceState(outState: Bundle) { if (::web.isInitialized) web.saveState(outState); super.onSaveInstanceState(outState) }
    @Deprecated("Legacy file chooser callback")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == 135) { if(resultCode==RESULT_OK) data?.data?.let { recruitPack.start(it) };return }
        if (requestCode == 134) { if(resultCode==RESULT_OK) data?.data?.let { memorialPack.start(it) };return }
        if (requestCode == 129) { if(resultCode==RESULT_OK) data?.data?.let { portraitPack.start(it) };return }
        if (requestCode == 128) { if(resultCode==RESULT_OK) data?.data?.let { musicPack.start(it) };return }
        if (requestCode == 127) { if(resultCode==RESULT_OK) data?.data?.let { titlePack.start(it) };return }
        if (requestCode == 102 && resultCode == RESULT_OK) { data?.data?.let{updater.importApk(it)}; return }
        if (requestCode == 101) { chooser?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data)); chooser = null }
    }
    private fun showNativeAlert(title:String, message:String, positive:String, negative:String?, onPositive:(()->Unit)?) {
        if(isFinishing || isDestroyed) return
        val dialog=android.app.AlertDialog.Builder(this).setTitle(title).setMessage(message)
        if(negative!=null) dialog.setNegativeButton(negative,null)
        dialog.setPositiveButton(positive){_,_->onPositive?.invoke()}.show()
    }
    private fun confirmInGame(title:String, message:String, positive:String, negative:String?="取消", notice:Boolean=false, onPositive:()->Unit) {
        if(isFinishing || isDestroyed) return
        if(pageReady && ::web.isInitialized) {
            val id=++nativeConfirmSeq
            pendingNativeConfirm=onPositive
            val payload=JSONObject()
                .put("id",id)
                .put("title",title)
                .put("message",message)
                .put("ok",positive)
                .put("notice",notice || negative==null)
            web.evaluateJavascript("window.AstralNativeConfirm&&window.AstralNativeConfirm.show("+JSONObject.quote(payload.toString())+")"){ result ->
                if(result!="true"){
                    pendingNativeConfirm=null
                    showNativeAlert(title,message,positive,if(notice) null else negative,onPositive)
                }
            }
            return
        }
        showNativeAlert(title,message,positive,if(notice) null else negative,onPositive)
    }
    private fun mainPage() = "https://"+host+"/assets/android-landscape.html"
    private fun destroyWebView() {
        if (!::web.isInitialized) return
        try {
            (web.parent as? ViewGroup)?.removeView(web)
            web.stopLoading()
            web.webViewClient = WebViewClient()
            web.webChromeClient = null
            web.destroy()
        } catch (e: Exception) { Log.e("AstralArchive", "Destroy WebView", e) }
    }
    private fun hideRetryOverlay() {
        retryOverlay?.let { overlay -> (overlay.parent as? ViewGroup)?.removeView(overlay) }
        retryOverlay = null
    }
    private fun showRetryOverlay(reason: String) {
        if (isFinishing || isDestroyed) return
        hideRetryOverlay()
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(48, 48, 48, 48)
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#F4FBFF"))
                cornerRadius = 28f
                setStroke(2, Color.parseColor("#9AC4E5"))
            }
        }
        val title = TextView(this).apply {
            text = "星界档案暂时无法打开"
            setTextColor(Color.parseColor("#1E4E78"))
            textSize = 22f
            gravity = Gravity.CENTER
        }
        val detail = TextView(this).apply {
            text = reason.take(180)
            setTextColor(Color.parseColor("#3D6F96"))
            textSize = 16f
            gravity = Gravity.CENTER
            setPadding(0, 18, 0, 28)
        }
        val reload = Button(this).apply {
            text = "重新加载"
            setTextColor(Color.parseColor("#1E4E78"))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#D7EEFC"))
                cornerRadius = 18f
                setStroke(2, Color.parseColor("#7EB6DC"))
            }
            setOnClickListener { reloadMainPage() }
        }
        panel.addView(title)
        panel.addView(detail)
        panel.addView(reload)
        val overlay = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#EAF6FF"))
            addView(panel, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
        }
        retryOverlay = overlay
        if (::root.isInitialized) root.addView(overlay, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    }
    private fun reloadMainPage() {
        hideRetryOverlay()
        pageReady = false
        if (!::web.isInitialized || web.parent == null) initWebView()
        if (::web.isInitialized) web.loadUrl(mainPage())
    }
    private fun recoverRenderer() {
        destroyWebView()
        val now = SystemClock.elapsedRealtime()
        rendererCrashes.removeAll { now - it > 15_000L }
        rendererCrashes.add(now)
        if (rendererCrashes.size >= 2) {
            initWebView()
            showRetryOverlay("页面进程多次异常，请重新加载")
            return
        }
        initWebView()
        web.loadUrl(mainPage())
    }
    private fun initWebView() {
        hideRetryOverlay()
        web = WebView(this)
        web.setBackgroundColor(iceBlue)
        accountSessionVault.install(web)
        if (::root.isInitialized) {
            root.removeAllViews()
            root.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        } else setContentView(web)
        web.addJavascriptInterface(DisplayBridge(), "AstralDisplay")
        web.addJavascriptInterface(DeviceBridge(), "AstralDevice")
        web.addJavascriptInterface(UpdateBridge(), "AstralUpdater")
        val loader = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web.settings.apply {
            javaScriptEnabled = true
            mediaPlaybackRequiresUserGesture = false
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val uri=request.url
                if(uri.scheme=="https"&&uri.host==host&&request.method=="GET"){
                    val requested=uri.path?.removePrefix("/assets/")
                    val p=OfficialArtAlias.packagedPath(requested)
                    val packagedUri=if(p!=null&&p!=requested)uri.buildUpon().path("/assets/$p").build() else uri
                    if(uri.query=="bundled=1" && (requested=="assets/audio/Everblue.mp3"||requested=="assets/audio/Little_by_Little.mp3"))
                        return loader.shouldInterceptRequest(uri.buildUpon().clearQuery().build())
                    val f=mediaSnapshot[requested]?.takeIf { it.isFile } ?: mediaSnapshot[p]?.takeIf { it.isFile } ?: musicPack.musicFile(requested)
                    if(f==null) recruitPack.serve(requested)?.let { return it }
                    if(f==null) memorialPack.serve(requested)?.let { return it }
                    if(f==null) portraitPack.serve(requested)?.let { return it }
                    if(f==null) titlePack.serve(requested)?.let { return it }
                    val mime=when(requested?.substringAfterLast('.')?.lowercase()){ "json"->if(requested==ResourceGroups.CONFIG||requested==ResourcePolicy.DATA_PATH)"application/json" else null;"png"->"image/png";"jpg","jpeg"->"image/jpeg";"webp"->"image/webp";"mp3"->"audio/mpeg";"ogg"->"audio/ogg";"wav"->"audio/wav";"m4a"->"audio/mp4";else->null }
                    if(f!=null&&mime!=null)try{
                        if(mime.startsWith("audio/")) {
                            val range=request.requestHeaders.entries.firstOrNull{it.key.equals("Range",ignoreCase=true)}?.value
                            return AudioResourceResponse.serve(f,mime,range)
                        }
                        return WebResourceResponse(mime,null,f.inputStream())
                    }catch(_:Exception){}
                    return loader.shouldInterceptRequest(packagedUri)
                }
                return loader.shouldInterceptRequest(uri)
            }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = request.url.host != host
            override fun onPageFinished(view: WebView, url: String) {
                if (url.startsWith(mainPage())) { pageReady = true; hideRetryOverlay() }
            }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (!request.isForMainFrame) return
                val reason = error.description?.toString()?.ifBlank { null } ?: "页面加载失败"
                runOnUiThread { showRetryOverlay(reason) }
            }
            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse) {
                if (!request.isForMainFrame) return
                runOnUiThread { showRetryOverlay("页面请求失败（HTTP ${errorResponse.statusCode}）") }
            }
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                Log.e("AstralArchive", "WebView renderer gone crash=${detail.didCrash()}")
                runOnUiThread { if (!isFinishing && !isDestroyed) recoverRenderer() }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                chooser?.onReceiveValue(null)
                chooser = callback
                return try { startActivityForResult(params.createIntent(), 101); true } catch (e: Exception) { chooser?.onReceiveValue(null); chooser = null; true }
            }
        }
        web.post { immersive(); applyRefresh() }
    }
}
