# 星界档案 Android v0.18.0（303）
在 Android Studio 打开本仓库的 android 目录，使用 JDK 17、Android SDK 35、Gradle 8.9。同步后执行 assembleDebug 或 assembleRelease。构建时从仓库根目录复制网页及原画资源，不依赖在线大厅。应用启动横屏并请求沉浸式全屏。独立 WebView 存档不与 Chrome 共用；先保留浏览器备份。

`android/app/build.gradle.kts` 是版本号与构建号的唯一数据源。当前候选为 `0.18.0`（`303`）。自动发布说明写在 `android/release-notes.json`，必须与 Gradle 版本一致。

`main` 上精确提交的 Android APK 与 Unified release preflight 成功后，Automatic production publication 会发布签名资源 `resource-updates/303/`，再发布 `ota/update.json` 与 GitHub Release `android-v0.18.0`。手动 `workflow_dispatch` 仍保留在 Android APK、独立资源构建和独立资源发布工作流中，作为兜底入口。
