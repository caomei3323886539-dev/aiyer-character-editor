package com.aiyer.astralarchive

import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.os.Build

class UpdateBadge : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if(intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val info=context.packageManager.getPackageInfo(context.packageName,0)
        if(context.getSharedPreferences("update_badge",Context.MODE_PRIVATE).getLong("opened",0)==info.longVersionCode)return
        val manager=channel(context)
        if(Build.VERSION.SDK_INT>=33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return
        if(!manager.areNotificationsEnabled())return
        val launch=Intent(context,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val pending=PendingIntent.getActivity(context,0,launch,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val notification=Notification.Builder(context,CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle("星界档案已更新")
            .setContentText("v"+info.versionName+" 安装完成，点击进入应用")
            .setContentIntent(pending).setAutoCancel(true).setOnlyAlertOnce(true).setNumber(1).build()
        try{manager.notify(ID,notification)}catch(_:SecurityException){}
    }
    companion object {
        private const val CHANNEL="astral_update_complete"
        private const val ID=914
        fun channel(context:Context):NotificationManager {
            val manager=context.getSystemService(NotificationManager::class.java)
            val channel=NotificationChannel(CHANNEL,"版本更新完成",NotificationManager.IMPORTANCE_LOW)
            channel.description="新版本安装完成后显示桌面更新角标"
            channel.setShowBadge(true)
            manager.createNotificationChannel(channel)
            return manager
        }
        fun opened(activity:Activity) {
            val info=activity.packageManager.getPackageInfo(activity.packageName,0)
            val prefs=activity.getSharedPreferences("update_badge",Context.MODE_PRIVATE)
            prefs.edit().putLong("opened",info.longVersionCode).apply()
            channel(activity).cancel(ID)
        }
        fun requestPermissionOnce(activity:Activity) {
            if(Build.VERSION.SDK_INT<33 || activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED)return
            val prefs=activity.getSharedPreferences("update_badge",Context.MODE_PRIVATE)
            if(prefs.getBoolean("asked",false))return
            prefs.edit().putBoolean("asked",true).apply()
            activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS),914)
        }
    }
}
