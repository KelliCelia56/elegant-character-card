# 发布 @kellicelia56/ecc

包名是 `@kellicelia56/ecc`，命令仍为 `ecc` 和 `elegant-character-card`。首次发布沿用 GitHub Release 的版本 `0.2.0`。原 Release 中的 `elegant-character-card-0.2.0.tgz` 使用上游包名，只用于离线安装和回退。

## 发布前检查

在仓库根目录使用 PowerShell。确认 `package.json`、锁文件和编辑器版本一致。

```powershell
$registry = 'https://registry.npmjs.org/'
$version = node -p "require('./package.json').version"
$package = "@kellicelia56/ecc@$version"
npm whoami --registry=$registry
npm view $package version --registry=$registry
```

首次发布时，账号应为 `kellicelia56`。若已查询到该版本，停止发布并检查版本号。首次发布前可能返回 `E404`，这只说明当前账号查不到该版本。其他错误需要先排查认证或网络。

```powershell
$out = New-Item -ItemType Directory -Path (Join-Path $env:TEMP "ecc-$([guid]::NewGuid())")
$tgz = Join-Path $out.FullName "kellicelia56-ecc-$version.tgz"
npm ci
if ($LASTEXITCODE) { throw '安装依赖失败' }
npm test
if ($LASTEXITCODE) { throw '测试失败' }
npm pack --pack-destination $out.FullName
if ($LASTEXITCODE) { throw '打包失败' }
npm publish $tgz --dry-run --access public --registry=$registry
if ($LASTEXITCODE) { throw '发布预演失败' }
Get-FileHash -Algorithm SHA256 -LiteralPath $tgz
```

- `prepack` 自动构建并复制资源。直接从项目目录发布时，`prepublishOnly` 还会运行测试。发布已打好的归档时，须在打包前单独跑测试。
- 核对预演中的包名、版本、公开权限和文件清单。包中应有 CLI、离线编辑器、两张 PNG、中文字段文档和运行依赖。检查未混入个人配置、密钥或测试卡。
- 用独立前缀试装该归档，检查 `ecc --version` 和 `ecc --help`。在 Termux 按 [README](../README.md#在-termux-安装或升级-ecc) 验证迁移和无 `LD_PRELOAD` 时的启动，再用示例卡跑 `validate`、`lint` 和 `build`。若要回退，将本次安装目录移到空闲位置，把迁移脚本输出的 `previous` 目录移回 `$PREFIX/opt/ecc`，再修复首行并复测。

## 正式发布

确认发布后，在同一终端上传刚验证过的归档，按 npm 提示完成双重验证。相同包名和版本号只能发布一次。发布成功后核对 `latest` 和下载地址。

```powershell
npm publish $tgz --access public --tag latest --registry=$registry
if ($LASTEXITCODE) { throw '请核对发布状态' }
npm view '@kellicelia56/ecc@latest' version dist.tarball dist.integrity --registry=$registry
```

参考 [npm 公开作用域包](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/)、[发布预演与版本规则](https://docs.npmjs.com/cli/v11/commands/npm-publish/)和[生命周期脚本](https://docs.npmjs.com/cli/v11/using-npm/scripts/)。
