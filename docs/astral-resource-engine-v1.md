# Astral Resource Engine V1.0 · Phase 02–03
独立分支开发，基准 bdd9fdfb8677305b06d44ebaa00a223e793f445e。不修改 dot 的角色选择候选版本，不发布 OTA。
新增 24 个许可目录（含旧四目录及构建生成 transition-hd），四个明确根级 WebP。仅 PNG/JPEG/WebP 与 audio 目录的 MP3/OGG/WAV/M4A。客户端代码门槛暂定 112，合并时必须核对实际已发布版本及保留门槛；不得向未安装新引擎的客户端签发扩展清单。
保留 schema=1、签名、哈希、原子激活及回退。JSON、SVG、字体、脚本、用户数据暂不开放。现有更新 UI 分类保持兼容。资源清单中的 PNG 哈希绑定与成组更新规则仍需后续解决（例如 transition-v6/manifest.json）；源仓库生成资源需用 APK 清单或构建生成物。未完成发布验收。
