# Elegant Character Card（优美角色卡）

`ecc` 把 SillyTavern 角色卡拆成 Markdown、YAML 和脚本文件。你可以单独改一句开场白、一条世界书设定或一段脚本，再打包成 PNG 或 JSON 导回酒馆。

## 下载 v0.2.0

| 想做什么 | 下载文件 | 怎么用 |
| --- | --- | --- |
| 在浏览器里编辑角色卡 | [ECC 文件工坊 · 单文件 HTML](https://github.com/KelliCelia56/elegant-character-card/releases/download/v0.2.0/ecc-studio.html) | 保存后用浏览器打开，支持离线使用 |
| 安装或升级 CLI | [@kellicelia56/ecc](https://www.npmjs.com/package/@kellicelia56/ecc) | [Termux 安装](#在-termux-安装或升级-ecc) · [电脑安装](#在电脑上安装或升级-ecc) |
| 离线安装 v0.2.0 | [elegant-character-card-0.2.0.tgz](https://github.com/KelliCelia56/elegant-character-card/releases/download/v0.2.0/elegant-character-card-0.2.0.tgz) | 使用旧包名，包内已含运行依赖 |

[GitHub Release](https://github.com/KelliCelia56/elegant-character-card/releases/tag/v0.2.0) · [更新日志](https://github.com/KelliCelia56/elegant-character-card/blob/main/CHANGELOG.md) · [上游项目](https://github.com/Lianues/elegant-character-card)

## 离线编辑器

1. 点 **导入文件** 选择角色卡 PNG 或 JSON，或点 **新建空卡**。
2. 在 **角色卡** 中修改设定和开场白。**世界书**、**正则脚本** 和 **酒馆助手** 各有独立编辑页。
3. 打开 **转换与导出**，勾选 **角色卡 PNG** 或 **酒馆兼容 JSON**，点 **生成下载包**。也可以选择 **ECC 仓库 ZIP**，解压后进入含 `_metadata.yaml` 的目录运行 `ecc build -f png`。

浏览器会在本机保存草稿。恢复草稿后若要沿用原图，请在导出页点 **选择 PNG 底图**，重新选取原卡。

## 在电脑上安装或升级 ecc

需要 Node.js 20+ 和 npm。首次安装和升级使用同一条命令。

```sh
npm install -g @kellicelia56/ecc@latest
ecc --version
```

若已全局安装旧包，先用 `npm ls -g --depth=0` 核对来源。确认是要替换的旧 ECC 且已保留安装包或源码后，运行 `npm uninstall -g elegant-character-card`，再装新包。两个包都提供 `ecc`，不要用 `--force` 覆盖同名命令。

## 在 Termux 安装或升级 ecc

把程序装到 `$PREFIX/opt/ecc`，让日常命令 `$PREFIX/bin/ecc` 始终指向这里。**首次安装或迁移旧入口时做完三步，以后升级只需重复第 1、3 步。**

[复制 AI 安装或升级提示词](#让-ai-帮你安装或升级)

### 1. 安装到独立目录

需要 Node.js 20+ 和 npm。缺少工具时运行 `pkg install nodejs-lts npm curl`。以下两种方式选一种，**每次安装或升级后都要运行 `termux-fix-shebang`**，这样手机 Agent 也能直接调用 `ecc`。

**通过 npm 安装或升级**

已装旧版 GitHub 安装包的用户，请先展开下方的迁移说明。

```sh
npm install -g --prefix "$PREFIX/opt/ecc" @kellicelia56/ecc@latest &&
termux-fix-shebang "$PREFIX/opt/ecc/bin/ecc" &&
"$PREFIX/opt/ecc/bin/ecc" --version
```

<details>
<summary>从旧版 .tgz 迁到 npm，或遇到 EEXIST</summary>

旧包 `elegant-character-card` 和新包 `@kellicelia56/ecc` 都要创建 `ecc`，直接混装可能报 `EEXIST`。用 `npm ls -g --prefix "$PREFIX/opt/ecc" --depth=0` 确认该目录只装了旧 ECC，再执行下面的命令。它会先试装新包，验证成功后才切换目录。已有 `$PREFIX/bin/ecc` 软链接指向 `../opt/ecc/bin/ecc` 时，完成后直接到第 3 步。

```sh
(
  set -eu
  dest="$PREFIX/opt/ecc"
  test ! -L "$dest"
  test "$(readlink -f "$dest/bin/ecc")" = "$dest/lib/node_modules/elegant-character-card/dist/cli/index.js"
  stage=$(mktemp -d "$PREFIX/opt/.ecc-migration-XXXXXX")
  npm install -g --prefix "$stage/next" @kellicelia56/ecc@latest
  termux-fix-shebang "$stage/next/bin/ecc"
  env -u LD_PRELOAD "$stage/next/bin/ecc" --version
  mv -T "$dest" "$stage/previous"
  mv -T "$stage/next" "$dest" || { mv -T "$stage/previous" "$dest"; exit 1; }
  echo "旧安装已备份到 $stage/previous"
)
```

</details>

**通过 GitHub Release 安装 v0.2.0**

仅在需要离线安装时使用。已经迁到 `@kellicelia56/ecc` 的目录请勿混装旧包。

```sh
version=0.2.0
file="elegant-character-card-$version.tgz"
cd "$HOME" &&
curl -fL --retry 3 -o "$file" \
  "https://github.com/KelliCelia56/elegant-character-card/releases/download/v$version/$file" &&
npm install -g --prefix "$PREFIX/opt/ecc" --offline --no-audit --no-fund "./$file" &&
termux-fix-shebang "$PREFIX/opt/ecc/bin/ecc" &&
"$PREFIX/opt/ecc/bin/ecc" --version
```

若已用浏览器将同名文件保存到 Termux 主目录，可跳过下载。设置 `version` 和 `file`、执行 `cd "$HOME"` 后，从 `npm install` 那行开始运行。确认最后输出的是目标版本。

### 2. 设置 ecc 入口（只做一次）

```sh
type -a ecc
ls -ld "$PREFIX/bin/ecc"
```

- 若两条命令都提示找不到，运行 `ln -s ../opt/ecc/bin/ecc "$PREFIX/bin/ecc"`。
- 若 `readlink -f "$PREFIX/bin/ecc"` 与 `readlink -f "$PREFIX/opt/ecc/bin/ecc"` 的输出相同，直接到第 3 步。
- 若 `ecc` 是写死旧项目路径的手写脚本或指向旧 ECC 的软链接，展开下方说明迁移。

<details>
<summary>手写启动脚本和旧软链接冲突，出现 Permission denied 时怎么处理？</summary>

这次实测中，`$PREFIX/bin/ecc` 是手写的 Bash 脚本，直接调用旧项目的 `dist/cli/index.js`。另两个旧链接 `$PREFIX/bin/elegant-character-card` 和 `$PREFIX/lib/node_modules/elegant-character-card` 都无法移动。用第 1 步的独立目录安装后，只需切换 `ecc` 入口，可以保留旧链接和源码。

先核对手写脚本中的路径或旧链接的目标。**确认入口属于旧 ECC 后**，将下方 `version` 设为第 1 步的目标版本，再备份原入口并切换链接。若脚本中使用了其他路径，请按实际情况调整检查条件。

```sh
(
  set -u
  version=0.2.0
  bin="$PREFIX/bin/ecc"
  target="$PREFIX/opt/ecc/bin/ecc"
  test "$("$target" --version)" = "$version" || exit 1
  if [ -L "$bin" ]; then
    test "$bin" -ef "$target" && exit 0
    readlink "$bin" | grep -Fq '/elegant-character-card/dist/cli/index.js' || exit 1
  else
    test -f "$bin" || exit 1
    grep -Fq '/elegant-character-card/dist/cli/index.js' "$bin" || exit 1
  fi
  backup=$(mktemp -d "$HOME/.ecc-backup-XXXXXX") || exit 1
  cp -Pp "$bin" "$backup/ecc" || exit 1
  echo "旧入口已备份到 $backup/ecc"
  ln -s ../opt/ecc/bin/ecc "$backup/next" &&
  mv -T "$backup/next" "$bin" &&
  test "$bin" -ef "$target"
)
```

</details>

### 3. 验证日常命令

用平时输入的 `ecc` 验证。第一步的完整路径可以绕过写死的旧脚本，所以要再检查一次日常入口。

```sh
hash -r
command -v ecc
readlink -f "$PREFIX/bin/ecc"
ecc --version
ecc
env -u LD_PRELOAD ecc --version
"$SHELL" -ic 'command -v ecc; ecc --version'
```

直接输入 `ecc` 应显示帮助。当前终端和新开的交互式 shell 都应命中 `$PREFIX/bin/ecc`，版本均为目标版本。软链接最终应指向 `$PREFIX/opt/ecc/lib/node_modules/` 下对应包的 `dist/cli/index.js`。

**手机 Agent 报 `/usr/bin/env: bad interpreter` 或 `spawn ecc ENOENT`** 时，先核对 `command -v ecc` 和上面的真实路径。部分进程没有加载 [Termux 的路径转接库](https://github.com/termux/termux-packages/wiki/Termux-execution-environment)，找不到标准 Node 脚本的 `/usr/bin/env`。若入口是上述独立安装，直接修复它，无需改系统目录或让 Agent 写死 JS 路径。

```sh
termux-fix-shebang "$PREFIX/opt/ecc/bin/ecc" &&
env -u LD_PRELOAD ecc --version
```

若仍显示旧版，用 `type -a ecc` 排查同名别名、函数和 PATH 顺序，检查 `~/.bashrc` 或 `~/.zshrc`，修正后重开终端再验证。

首次访问手机文件时，执行 `termux-setup-storage` 并授权。将角色卡放在共享存储中，方便 MT 管理器直接编辑。

### 让 AI 帮你安装或升级

把对应的提示词发给能操作你设备终端的 AI。

<details>
<summary>通过 npm 安装、迁移或升级到最新正式版的 AI 提示词</summary>

```text
请安装或升级我的 Termux 日常命令 ecc，使用 @kellicelia56/ecc 的最新正式版。
https://www.npmjs.com/package/@kellicelia56/ecc

1. 记录 type -a ecc、command -v ecc、readlink -f "$PREFIX/bin/ecc" 和 ecc --version 的结果。
   检查 Node.js 20+ 和 npm。保留可回退的旧版安装包或副本。
2. 用 npm view @kellicelia56/ecc@latest version --registry=https://registry.npmjs.org/ 核对版本。
   新安装或同名升级用 npm install -g --prefix "$PREFIX/opt/ecc" @kellicelia56/ecc@latest。
   如独立目录里是旧包 elegant-character-card，先在同级临时目录试装并验证，再备份旧目录并切换，避免 EEXIST。不要用 --force。
   每次安装后运行 termux-fix-shebang "$PREFIX/opt/ecc/bin/ecc"，再用 "$PREFIX/opt/ecc/bin/ecc" --version 核对版本。
3. 复用 "$PREFIX/bin/ecc" 到 ../opt/ecc/bin/ecc 的软链接。缺失时补建。
   若是调用旧 ECC 的手写脚本或链接，先备份入口本身再切换。归属不明时先问我。
   若旧全局包或长命令的软链接无法移动，保留它们，继续使用独立目录。
4. 当前终端执行 hash -r，检查 command -v ecc、ecc --version、ecc --help 和 env -u LD_PRELOAD ecc --version。
   再用 "$SHELL" -ic 'command -v ecc; ecc --version; ecc --help' 验证新终端。
   若仍命中旧版，排查别名、函数、PATH 顺序和启动文件，修复后复测。
   确认两处直接输入 ecc 都经由 "$PREFIX/bin/ecc" 运行独立目录中的目标版本。
保留我的角色卡、备份和源码，报告升级前后的版本、实际路径和备份位置。
```

</details>

<details>
<summary>用 GitHub 离线包安装 v0.2.0 的 AI 提示词</summary>

```text
请在我的 Termux 中安装 Elegant Character Card 0.2.0。

1. 检查 Node.js 20+、npm 和 curl，只补装缺少的工具。
   用 type -a ecc、command -v ecc 和 ls -ld "$PREFIX/bin/ecc" 检查已有命令。
2. 下载到 Termux 主目录，核对 SHA-256 后再安装。
   https://github.com/KelliCelia56/elegant-character-card/releases/download/v0.2.0/elegant-character-card-0.2.0.tgz
   279c6bab7ae0393049401a1c17309b2ba9612f0494b352e61715d7f4e93a904e
3. 若独立目录已装 @kellicelia56/ecc，不要混装旧包。否则用 npm install -g --prefix "$PREFIX/opt/ecc" --offline 安装下载的本地 .tgz。
   运行 termux-fix-shebang "$PREFIX/opt/ecc/bin/ecc" 修复手机 Agent 的启动路径。
   确认 "$PREFIX/opt/ecc/bin/ecc" --version 输出 0.2.0。
4. 将 "$PREFIX/bin/ecc" 链接到 ../opt/ecc/bin/ecc。已有正确链接就复用。
   若是旧 ECC 手写脚本或旧 ECC 链接，先备份入口本身再切换。归属不明时先问我。
   如果全局包和长命令的旧链接报 Permission denied，保留它们并继续用独立目录。
5. 在当前终端执行 hash -r、command -v ecc、ecc --version、ecc --help 和 env -u LD_PRELOAD ecc --version。
   再用 "$SHELL" -ic 'command -v ecc; ecc --version; ecc --help' 验证新终端。
   两处都应经由 "$PREFIX/bin/ecc" 启动独立目录中的 0.2.0。
   若仍命中旧版，排查别名、函数、PATH 和启动文件，修好后复测。
保留我的角色卡、备份和源码，告诉我安装路径、备份位置和验证结果。
```

</details>

## 用 Termux 和 MT 管理器修改角色卡

### 1. 在 Termux 拆卡

在 Termux 进入角色卡所在目录。示例卡 `Mira.png` 的角色名是 Mira，拆分后会生成 `Mira/`，底图保存在 `Mira/character.png`。

```sh
ecc repo Mira.png
```

<img src="https://raw.githubusercontent.com/KelliCelia56/elegant-character-card/main/docs/images/termux-repo.png" width="640" alt="Termux 执行 ecc repo Mira.png，生成 Mira 目录">

### 2. 在 MT 管理器编辑

左侧打开 `Mira/`，右侧进入 `world_book/entries/`。以“雾港灯塔”为例，改正文就打开 `0_雾港灯塔.md`，改触发词或插入位置就打开同名的 `.yaml`。

<img src="https://raw.githubusercontent.com/KelliCelia56/elegant-character-card/main/docs/images/mt-files.png" width="560" alt="MT 管理器双栏显示角色目录和世界书条目，每条都有同名的 Markdown 与 YAML 文件">

开场白在 `message/0.md`，备选开场白从 `1.md` 开始。MT 管理器生成的 `0.md.bak` 可以留在原处，校验和打包时会提示警告并跳过它。`.md` 文件仍需用数字命名。

<img src="https://raw.githubusercontent.com/KelliCelia56/elegant-character-card/main/docs/images/mt-greeting.png" width="640" alt="MT 管理器打开 0.md，开场白以 Mira 和灯塔的场景开头">

### 3. 回到 Termux 检查并打包

在角色目录中，先用 `validate` 校验文件格式，再用 `lint` 检查条目和脚本。`-o` 填写不含扩展名的路径，生成的 `Mira2.png` 与原卡放在一起，可直接导入 SillyTavern。

```sh
cd Mira
ecc validate .
ecc lint .
ecc build -f png -o ../Mira2
```

<img src="https://raw.githubusercontent.com/KelliCelia56/elegant-character-card/main/docs/images/termux-build.png" width="640" alt="Termux 中 lint 通过，build 使用仓库底图生成 Mira2.png">

运行 `ecc info ../Mira2.png --entries`，可核对导出后每条世界书设定的启用状态、关键词、位置和深度。

## 常用命令

以下命令在 `Mira/` 的上级目录运行。

| 需求 | 命令 |
| --- | --- |
| 从空卡开始 | `ecc init Mira` |
| 提取 PNG 内的原始 JSON | `ecc extract Mira.png` |
| 从 JSON 拆卡 | `ecc repo Mira.json` |
| 导出酒馆兼容 JSON | `ecc build Mira` |
| 指定 PNG 底图 | `ecc build Mira -f png -b cover.png` |
| 拆分、重建独立世界书 | `ecc world-book repo book.json -o lore` → `ecc world-book build lore -o edited.json` |

字段说明见[角色卡仓库文档](https://github.com/KelliCelia56/elegant-character-card/blob/main/src/docs/README.md)和[独立世界书文档](https://github.com/KelliCelia56/elegant-character-card/blob/main/src/docs/worldBook/README.md)，拆卡时也会复制到生成目录的 `docs/` 下。

## 从源码安装

需要 Node.js 20+、npm 和 Git。以下步骤适合在电脑上开发和调试。

```sh
cd ~
git clone https://github.com/KelliCelia56/elegant-character-card.git
cd elegant-character-card
npm ci
npm run link
ecc --help
```

在 Termux 中已有日常命令时，`npm run link` 可能与旧软链接冲突。完成 `npm ci` 后运行 `npm pack`，它会自动构建。将上面 npm 命令中的 `@kellicelia56/ecc@latest` 换成生成的本地 `.tgz` 路径，按相同流程安装或迁移，再验证 `ecc`。
