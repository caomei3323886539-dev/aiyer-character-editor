package com.aiyer.astralarchive

import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.os.Build

class UpdateBadge : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if(intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val prefs=context.getSharedPreferences("update_badge",Context.MODE_PRIVATE)
        val info=context.packageManager.getPackageInfo(context.packageName,0)
        prefs.edit().putLong("received",System.currentTimeMillis()).putString("receivedVersion",info.versionName).apply()
        val result=if(prefs.getLong("opened",0)==info.longVersionCode)"新版本已打开" else post(context,false)
        prefs.edit().putString("result",result).apply()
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
        private const val TEST_ID=915
        private fun post(context:Context,test:Boolean):String {
            val manager=channel(context)
            if(Build.VERSION.SDK_INT>=33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return "未授权通知"
            if(!manager.areNotificationsEnabled())return "应用通知已关闭"
            val c=manager.getNotificationChannel(CHANNEL)
            if(c.importance==NotificationManager.IMPORTANCE_NONE)return "通知渠道已关闭"
            val info=context.packageManager.getPackageInfo(context.packageName,0)
            val launch=Intent(context,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            val pending=PendingIntent.getActivity(context,0,launch,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val notification=Notification.Builder(context,CHANNEL)
                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentTitle(if(test)"星界档案角标测试" else "星界档案已更新")
                .setContentText(if(test)"返回桌面查看角标，重新进入应用后清除" else "v"+info.versionName+" 安装完成，点击进入应用")
                .setContentIntent(pending).setAutoCancel(true).setOnlyAlertOnce(true).setNumber(1).build()
            return try{manager.notify(if(test)TEST_ID else ID,notification); "通知已提交"}catch(e:SecurityException){"通知发送失败"}
        }
        fun diagnostics(activity:Activity) {
            val manager=channel(activity)
            val c=manager.getNotificationChannel(CHANNEL)
            val prefs=activity.getSharedPreferences("update_badge",Context.MODE_PRIVATE)
            val time=prefs.getLong("received",0)
            val date=if(time==0L)"暂无记录" else java.text.DateFormat.getDateTimeInstance().format(java.util.Date(time))
            val permission=Build.VERSION.SDK_INT<33 || activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED
            val message="通知权限："+(if(permission)"已授权" else "未授权")+"\n应用通知："+(if(manager.areNotificationsEnabled())"开启" else "关闭")+"\n更新渠道："+(if(c.importance!=NotificationManager.IMPORTANCE_NONE)"开启" else "关闭")+"\n渠道允许角标："+(if(c.canShowBadge())"是" else "否")+"\n最近更新广播："+date+" "+prefs.getString("receivedVersion","")+"\n广播处理："+prefs.getString("result","暂无记录")+"\n桌面全局角标状态需在系统设置中确认。"
            AlertDialog.Builder(activity).setTitle("原生角标诊断").setMessage(message)
                .setPositiveButton("测试红点"){_,_->
                    val result=post(activity,true)
                    android.widget.Toast.makeText(activity,result,android.widget.Toast.LENGTH_LONG).show()
                    if(result=="通知已提交")activity.moveTaskToBack(true)
                }.setNeutralButton("通知设置"){_,_->
                    activity.startActivity(Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,activity.packageName))
                }.setNegativeButton("关闭",null).show()
        }
        fun opened(activity:Activity) {
            val info=activity.packageManager.getPackageInfo(activity.packageName,0)
            val prefs=activity.getSharedPreferences("update_badge",Context.MODE_PRIVATE)
            prefs.edit().putLong("opened",info.longVersionCode).apply()
            channel(activity).apply { cancel(ID); cancel(TEST_ID) }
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
