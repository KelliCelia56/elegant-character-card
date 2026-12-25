# 更新日志

## 0.2.1（2026-12-25）

- 同步 npm 和 GitHub 的 README。安装和升级都可运行 `npm install -g @kellicelia56/ecc@latest`，离线安装包也使用同一包名。
- 合并 AI 安装与升级提示词，要求在普通 Termux、dsh（3080）和 dsh-ubuntu（3081）各自的会话中实测命令路径、版本、帮助输出和退出码。
- 补充 [Termux 排障指南](https://github.com/KelliCelia56/elegant-character-card/blob/v0.2.1/docs/termux.md)，说明如何排查 ADB 安装后的 SELinux 标签问题，以及如何在 3080 启动脚本中一次性配置 `termux-exec`，免去升级后手动修改 shebang 的步骤。
- 精简手机拆卡示例，保留 Termux 拆卡和 MT 管理器编辑开场白两张截图。离线编辑器的版本标识同步至 `0.2.1`。

[下载 v0.2.1](https://github.com/KelliCelia56/elegant-character-card/releases/tag/v0.2.1) · [查看安装说明](https://github.com/KelliCelia56/elegant-character-card/blob/v0.2.1/README.md)

## 0.2.0（2026-12-25）

本仓库首次发布，汇总自上游 `0.1.9` 以来的改动。

### 离线编辑与安装

- 新增单文件编辑器 ECC 文件工坊。用浏览器打开 HTML 就能导入 PNG 或 JSON，编辑开场白、世界书、正则脚本和酒馆助手脚本，导出角色卡或可交给 CLI 构建的仓库 ZIP。
- 提供含运行依赖的 `elegant-character-card-0.2.0.tgz`。Termux 装好 Node.js 20+ 和 npm 后，可直接从本地安装包离线安装。
- CLI 从 `package.json` 读取版本号，测试也会核对编辑器显示的版本。

### 拆卡与编辑

- 酒馆助手脚本的配置和源码分别保存为 YAML 和 JS。支持嵌套文件夹，兼容旧版拆分的 JSON 脚本。
- `ecc validate` 支持直接检查角色卡和独立世界书目录，YAML 解析失败时会标出文件、行和列。
- 新增 `ecc lint`，检查世界书索引冲突、空关键词、启用但正文为空的条目以及正则脚本重名等问题。
- `ecc info <角色卡> --entries` 可逐条查看世界书设定的启用状态、关键词、位置和深度。

### 兼容性与修复

- MT 管理器生成的 `message/0.md.bak` 可以留在原处。校验、检查和构建时会汇总警告，跳过开场白与群聊问候目录中的非 `.md` 文件，保留原文件。`message/` 中的 Markdown 文件名仍须为数字。
- 修复导入 V2 角色卡时可能丢失开场白、备选问候和内嵌世界书的问题。没有 ID 的世界书条目按顺序编号，避免拆分时互相覆盖。
- 导出时，如果 `extensions.world` 为空，自动填入内嵌世界书名。条目中的第三方扩展字段也会随卡导出。
- PNG 和 CLI 测试改用内置空卡，新克隆的仓库可直接运行测试。

[下载 v0.2.0](https://github.com/KelliCelia56/elegant-character-card/releases/tag/v0.2.0) · [查看安装说明](https://github.com/KelliCelia56/elegant-character-card/blob/v0.2.0/README.md)
