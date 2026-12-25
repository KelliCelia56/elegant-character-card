# Termux 安装与迁移

[首次安装和日常升级](../README.md#在-termux-安装或升级-ecc) · [AI 提示词](../README.md#让-ai-帮你安装或升级)

在原生 Termux 中检查入口和包名。手写脚本、旧版 GitHub 包和 npm 包都可能输出 `0.2.0`，请同时看安装路径。

```sh
type -a ecc
ls -ld "$PREFIX/bin/ecc"
readlink -f "$PREFIX/bin/ecc"
npm ls -g --prefix "$PREFIX/opt/ecc" --depth=0
```

| 检查结果 | 操作 |
| --- | --- |
| 独立目录为空或只装了 `@kellicelia56/ecc` | 按 README 安装或升级。升级前把已有目录备份到空闲位置 |
| 独立目录里只有 `elegant-character-card` | 按下面的步骤迁移，避免两个包争用 `ecc` 导致 `EEXIST` |
| `$PREFIX/bin/ecc` 是旧脚本或指向源码的链接 | 安装并验证独立目录中的新包，再切换入口 |
| Agent 报 `bad interpreter`、`/usr/bin/env: bad interpreter` 或 `spawn ecc ENOENT` | 核对命令路径，再修复脚本首行 |

## 从 GitHub 安装包迁到 npm

确认 `$PREFIX/opt/ecc` 仅供旧 ECC 使用后执行。脚本会在同级临时目录安装并试跑新版本，再把旧安装移到 `previous`。已有 `../opt/ecc/bin/ecc` 链接会继续生效。

```sh
(
  set -eu
  version=$(npm view @kellicelia56/ecc@latest version --registry=https://registry.npmjs.org/)
  dest="$PREFIX/opt/ecc"
  test -d "$dest" && test ! -L "$dest" || exit 1
  test "$(readlink -f "$dest/bin/ecc")" = "$dest/lib/node_modules/elegant-character-card/dist/cli/index.js"
  stage=$(mktemp -d "$PREFIX/opt/.ecc-migration-XXXXXX")
  npm install -g --prefix "$stage/next" "@kellicelia56/ecc@$version"
  termux-fix-shebang "$stage/next/bin/ecc"
  test "$(env -u LD_PRELOAD "$stage/next/bin/ecc" --version)" = "$version"
  echo "备份目录为 $stage/previous"
  mv -T "$dest" "$stage/previous"
  if ! mv -T "$stage/next" "$dest"; then
    mv -T "$stage/previous" "$dest"
    exit 1
  fi
)
```

若短命令入口缺失，运行 `ln -s ../opt/ecc/bin/ecc "$PREFIX/bin/ecc"`。切换后按下方步骤验证。若要回退，把新安装移到空闲目录，将备份的 `previous` 移回 `$PREFIX/opt/ecc`，再修复首行并验证。

## 替换手写启动脚本或旧软链接

先按 [README](../README.md#在-termux-安装或升级-ecc) 将新包装到独立目录。若最后提示入口冲突，先确认 `"$PREFIX/opt/ecc/bin/ecc" --version` 正常。用 `readlink "$PREFIX/bin/ecc"` 查看链接目标，普通脚本用 `head "$PREFIX/bin/ecc"` 核对内容。确认入口调用旧项目的 `elegant-character-card/dist/cli/index.js` 后再运行。路径不同或归属不明时，先检查来源。

```sh
(
  set -eu
  version=$(node -p "require('$PREFIX/opt/ecc/lib/node_modules/@kellicelia56/ecc/package.json').version")
  bin="$PREFIX/bin/ecc"
  target="$PREFIX/opt/ecc/bin/ecc"
  termux-fix-shebang "$target"
  test "$(env -u LD_PRELOAD "$target" --version)" = "$version" || exit 1
  if [ -L "$bin" ]; then
    test "$bin" -ef "$target" && exit 0
    readlink "$bin" | grep -Fq '/elegant-character-card/dist/cli/index.js' || exit 1
  else
    test -f "$bin" || exit 1
    grep -Fq '/elegant-character-card/dist/cli/index.js' "$bin" || exit 1
  fi
  backup=$(mktemp -d "$HOME/.ecc-backup-XXXXXX") || exit 1
  cp -Pp "$bin" "$backup/ecc"
  echo "旧入口已备份到 $backup/ecc"
  ln -s ../opt/ecc/bin/ecc "$backup/next"
  mv -T "$backup/next" "$bin"
  if ! test "$bin" -ef "$target" || ! env -u LD_PRELOAD "$bin" --version; then
    cp -Pp "$backup/ecc" "$backup/restore"
    mv -T "$backup/restore" "$bin"
    exit 1
  fi
)
```

如果旧的 `$PREFIX/bin/elegant-character-card` 或 `$PREFIX/lib/node_modules/elegant-character-card` 报 `Permission denied`，可保留它们。短命令 `ecc` 使用独立目录。若要恢复旧入口，用 `cp -Pp` 将备份复制到空闲路径，再用 `mv -T` 替换 `$PREFIX/bin/ecc`。

## 验证终端和手机 Agent

npm 更新会重写启动脚本。部分 Agent 环境会跳过 [Termux 的路径转接](https://github.com/termux/termux-packages/wiki/Termux-execution-environment)，导致 `/usr/bin/env` 启动失败。确认入口属于独立安装后，按以下方式修复和验证。

```sh
termux-fix-shebang "$PREFIX/opt/ecc/bin/ecc" &&
hash -r &&
command -v ecc &&
readlink -f "$(command -v ecc)" &&
ecc --version &&
ecc --help &&
env -u LD_PRELOAD ecc --version &&
"$SHELL" -ic 'command -v ecc && ecc --version'
```

预期命中 `$PREFIX/bin/ecc`，最终路径为 `$PREFIX/opt/ecc/lib/node_modules/@kellicelia56/ecc/dist/cli/index.js`。若仍命中旧版，用 `type -a ecc` 检查别名、函数和 PATH 顺序，检查 `~/.bashrc` 或 `~/.zshrc` 中的旧设置。

在 dsh 和 dsh-ubuntu 各开一个会话，直接运行 `command -v ecc` 和 `ecc --version`。进入含 `_metadata.yaml` 的角色目录后运行 `ecc validate .` 和 `ecc lint .`。若 Agent 从 `/` 启动，先用 `pwd` 确认目录。共享存储可用路径取决于挂载方式，可以检查 `/sdcard`、`~/sdcard` 和 `~/storage/shared`。

## 离线安装 v0.2.0

从 [GitHub Release](https://github.com/KelliCelia56/elegant-character-card/releases/download/v0.2.0/elegant-character-card-0.2.0.tgz) 下载含运行依赖的旧包，放在 Termux 主目录。此包使用 `elegant-character-card`，请使用空的独立目录，避免与 npm 版混装。

```sh
(
  set -eu
  cd "$HOME"
  file=elegant-character-card-0.2.0.tgz
  echo "279c6bab7ae0393049401a1c17309b2ba9612f0494b352e61715d7f4e93a904e  $file" | sha256sum -c -
  npm install -g --prefix "$PREFIX/opt/ecc" --offline --no-audit --no-fund "./$file"
  termux-fix-shebang "$PREFIX/opt/ecc/bin/ecc"
  env -u LD_PRELOAD "$PREFIX/opt/ecc/bin/ecc" --version
)
```

确认输出 `0.2.0`。若 `$PREFIX/bin/ecc` 尚未创建，运行 `ln -s ../opt/ecc/bin/ecc "$PREFIX/bin/ecc"`。已有正确链接时直接执行 `ecc --version`。离线包的真实路径含 `node_modules/elegant-character-card/`。

<details>
<summary>复制给 AI 的离线安装提示词</summary>

```text
请在 Termux 用本地包离线安装 ECC 0.2.0，先确认已具备 Node.js 20+、npm 和 termux-fix-shebang。
安装包为 $HOME/elegant-character-card-0.2.0.tgz，预期 SHA-256 为
279c6bab7ae0393049401a1c17309b2ba9612f0494b352e61715d7f4e93a904e
请先核对摘要和旧入口。若已安装 @kellicelia56/ecc 或遇到同名命令冲突，保留原安装并告知我。
在空的 $PREFIX/opt/ecc 中用 npm install -g --prefix "$PREFIX/opt/ecc" --offline --no-audit --no-fund 安装该文件。
运行 termux-fix-shebang "$PREFIX/opt/ecc/bin/ecc"，将缺失的 "$PREFIX/bin/ecc" 链接到 ../opt/ecc/bin/ecc。
在当前和新交互式 shell 实测 ecc --version、ecc --help 和 env -u LD_PRELOAD ecc --version。
报告安装路径、实际包名和验证结果，保留所有备份、角色卡和源码。
```

</details>
