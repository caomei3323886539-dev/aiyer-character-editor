# 星界档案 Android v0.18.0（303）
在 Android Studio 打开本仓库的 android 目录，使用 JDK 17、Android SDK 35、Gradle 8.9。同步后执行 assembleDebug 或 assembleRelease。构建时从仓库根目录复制网页及原画资源，不依赖在线大厅。应用启动横屏并请求沉浸式全屏。独立 WebView 存档不与 Chrome 共用；先保留浏览器备份。

`android/app/build.gradle.kts` 是版本号与构建号的唯一数据源。当前已正式上线的 Android 玩家客户端为 `0.18.0`（`303`）。自动发布说明写在 `android/release-notes.json`，必须与 Gradle 版本一致。

Android 玩家客户端使用独立的 `M.m.p` 编号，与 Web 内部编辑工具 `Studio v8.x` 不是同一套版本。`versionName` 必须是纯数字三段式。历史基线 `versionCode <= 303`（含当前线上 `0.18.0` / `303`）继续有效。此后每个新客户端必须满足方案 B：`versionCode = M * 1,000,000 + m * 10,000 + p * 100 + build`，其中 `m`、`p` 为 `0–99`，末两位 `build` 为 `00–99`。例如 `0.18.1` 对应 `180100..180199`，`0.19.0` 对应 `190000..190099`，`1.0.0` 对应 `1000000..1000099`。功能里程碑升 `m`，热修复升 `p`，仅热更资源 `R` 或公告 `C` 时不改客户端版本号。完整规则见 `android/RELEASE_POLICY.md`。

`main` 上精确提交的 Android APK 与 Unified release preflight 成功后，Automatic production publication 会发布签名资源 `resource-updates/303/`，再发布 `ota/update.json` 与 GitHub Release `android-v0.18.0`。若 Gradle、资源和已发布 OTA 仍是同一 `0.18.0 (303)` 产物，自动发布会幂等 skip。手动 `workflow_dispatch` 仍保留在 Android APK、独立资源构建和独立资源发布工作流中，作为兜底入口。
