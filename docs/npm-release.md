# 发布 @kellicelia56/ecc

日常发布使用 GitHub Actions 和 npm 可信发布（OIDC）。完成一次性绑定后，只需有仓库推送权限，本机无需 `npm login`、发布验证码或长期 npm 令牌。

## 发布一个正式版

先在 `main` 提交功能改动和 `CHANGELOG.md`，确认工作区干净。首次发布前先完成下方绑定。在仓库根目录运行一条命令，把示例版本换成计划发布的版本。

```sh
npm run release -- 0.3.1
```

命令会更新 `package.json`、`package-lock.json`、离线编辑器版本和 README 中的版本链接，提交后创建带注释的版本标签，再将 `main` 和该标签一起推到 `origin`。推送成功后，在 [发布工作流](https://github.com/KelliCelia56/elegant-character-card/actions/workflows/publish.yml) 查看结果。

**推送正式标签会公开发布。** 手动推送形如 `v1.2.3` 的标签也会触发同一流程。普通分支推送和预发布标签不会触发发布。

## 首次绑定

在准备好首次正式发版时，由包维护者打开 [npm 包设置](https://www.npmjs.com/package/@kellicelia56/ecc) → Settings → Trusted publishing，选择 GitHub Actions，按下表填写并完成 npm 身份验证。**绑定后须在 2 天内首次成功发布**，过期后需重新绑定。预演无法激活绑定。[npm 可信发布说明](https://docs.npmjs.com/trusted-publishers/)

| npm 设置项 | 填写内容 |
| --- | --- |
| Organization or user | `KelliCelia56` |
| Repository | `elegant-character-card` |
| Workflow filename | `publish.yml` |
| Environment name | `npm` |
| Allowed actions | 勾选直接发布 `npm publish` |

GitHub 仓库的 `npm` 环境仅允许符合 `v*.*.*` 的标签部署。只有发布任务能申请 OIDC 身份。工作流名、环境名和仓库名须与 npm 设置一致。

## 预演、验收和重试

- **预演**　在发布工作流页面选择 Run workflow，选中 `main` 后运行。流程执行 `npm ci`、`npm test`、`npm pack` 和空缓存离线试装，检查两个命令、两张 PNG、编辑器和中文文档。可从 `ecc-npm` 下载归档。手动运行始终跳过正式发布。
- **正式发布**　工作流核对标签版本和 `main` 提交历史，上传通过试装的同一份归档，再从 npm 下载并逐字节比对，核对 `latest`。发布后可按 [Termux 验收步骤](termux.md#三处验收) 在普通 Termux、dsh 和 dsh-ubuntu 实测。
- **推送中断**　在同一提交上重跑原命令，复用本地标签。标签已推送时，在 GitHub Actions 中选择 Re-run failed jobs 重试失败的任务。
- **npm 已接收但下载延迟**　工作流会自动重试下载。如果核验仍失败，重跑发布任务。目标版本已是 `latest` 时只复核归档。已发布的版本无法覆盖，修正内容请用新版本。
