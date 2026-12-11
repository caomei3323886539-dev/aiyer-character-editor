# 全服官方图鉴
Android / Web：角色 → 官方图鉴。不要求登录，不读写私人档案、账号持有数据或战斗进度。
客户端只读 `GET /v1/world-catalog`；服务端使用匿名授权调用 `astral_world_catalog()`。
函数是 SECURITY INVOKER，保留原有 RLS，并额外限定当前已生效的 published 版本。
只返回公开简介、四技能名称及资源校验清单；不返回技能结算、数值、持有或账号数据。
旧 `/v1/catalog` 保持不变。

Android 从现有官方 Web 发布地址读取独立的版本化 PNG；Web 读取同站点路径。两端校验字节数、
PNG 文件头和 SHA-256；损坏或未上传时不显示图片。同步失败不会将旧的已撤下条目伪装成当前目录。

隔离验收顺序：应用 `backend/astral-online/public-world-catalog.sql`、部署现有 astral-account Edge 路由、
运行角色发布/更新/退场夹具；制作 APK 并通过两个独立访客会话验证入口。正式管理员审核和签名发行不变。
上线须在已批准生产环境应用 SQL、更新 Edge 函数，然后通过现有发布链部署已审批角色及同版本 PNG。
禁止将夹具资产、未审批角色、服务端凭证或私人档案上传到正式环境；此改动不包含生产部署。

## 图鉴持有显示
安卓图鉴复用现有进程内会话读取既有 collection 接口，仅在 UI 使用官方角色 ID 和等级。
游客仍浏览同一全服角色清单；读不到持有信息时明确显示「持有状态未同步」，不伪造持有。
头像按持有分组；未持有只压暗头像，点击后仍以原色显示独立的公开资料与技能页。
不读取或写回私人档案，不把图鉴显示当成角色归属、战斗或养成授权。

## 正式连接与角色验收
`node backend/astral-online/world-catalog-acceptance.mjs` 采用客户端同一项目配置，分别验证 Android 与
网页来源、公开结果一致、旧目录兼容、游客不能读持有列表、其他来源被拒。空目录通过仅表示
连接可用，不代表有角色上线。

角色签名发布并上传同版本立绘以后，以 `node backend/astral-online/world-catalog-acceptance.mjs CHR-xxxxxx 1`
核对指定角色版本及三张资源的 PNG、字节数、SHA-256。仍需单独做 Android 实机和网页界面验收；
脚本不改数据库、不启用发行、不发角色、也不写钱包或持有状态。

2026-12-11 联调：生产 read-only SQL 与 Edge 路由已部署，Android/Web 来源均收到 HTTP 200，
角色目录为 0。发行总开关保持锁定。GitHub Pages 的正式图鉴页面仍未发布；安卓 172 已包含界面。
