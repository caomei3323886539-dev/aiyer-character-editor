# 大厅旧素材清理

本批仅移除 6 张无运行时引用的旧大厅 PNG（共 1,990,267 源字节），不修改大厅布局、版本号、发布配置和玩家数据。

| 处理 | 素材 | 原因 |
| --- | --- | --- |
| 从当前客户端资源移除 | `assets/landscape/lobby-{combat,data,edit,settings,switch}.png` | 旧快捷按钮图，现有任何客户端入口均未加载。原签名资源包 70/1、70/2、90/1 的同名文件和清单保留。 |
| 从当前客户端资源移除 | `assets/landscape/astral-nav-selected-v096.png` | 旧底栏高亮；导航回归测试已要求不得重新引用。 |
| 留待新大厅接手 | `hall_bg_{day,sunset,night}.png`、`metatelon-lobby.png` | 现大厅时段和启动/加载兜底使用；U 终端也读取白天图。 |
| 留待新大厅接手 | `lobby-collection.png`、`astral-nav-rail-v025.png`、`astral-nav-rail-v096.png`、`astral-nav-v023.png` | 旧 CSS 或启动预加载仍有引用。先删除加载路径并以新资源验证，再退役。 |
| 保留共用资源 | `assets/navigation/`、`assets/lobby-topbar/`、邀请图标、标题原画、`assets/loading-v1/` | 导航、共用页面、启动和黑屏读条仍在使用，不能按旧大厅目录一并删除。 |

合入新版大厅前，以新分支重新查一次上述六个文件名，再通过 Android 入口检查大厅初次进入、离开后返回、顶栏账号/货币/换角色/邮箱/设置、底栏、U 终端；确认新版页面及其兜底不会请求已退役文件。不更改 `resource-updates/` 历史内容，也不发布 OTA。
