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
