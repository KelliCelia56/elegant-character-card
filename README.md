# Elegant Character Card（优美角色卡）

`ecc` 把 SillyTavern 角色卡拆成 Markdown、YAML 和脚本文件。你可以单独改一句开场白、一条世界书设定或一段脚本，再打包成 PNG 或 JSON 导回酒馆。

## 下载 v0.2.0

| 想做什么 | 下载文件 | 怎么用 |
| --- | --- | --- |
| 在浏览器里编辑角色卡 | [ECC 文件工坊 · 单文件 HTML](https://github.com/KelliCelia56/elegant-character-card/releases/download/v0.2.0/ecc-studio.html) | 保存后用浏览器打开，支持离线使用 |
| 在 Termux 或电脑上拆卡、校验、打包 | [elegant-character-card-0.2.0.tgz](https://github.com/KelliCelia56/elegant-character-card/releases/download/v0.2.0/elegant-character-card-0.2.0.tgz) | 需要 Node.js 20+ 和 npm，包内已含运行依赖 |

[GitHub Release](https://github.com/KelliCelia56/elegant-character-card/releases/tag/v0.2.0) · [更新日志](./CHANGELOG.md) · [上游项目](https://github.com/Lianues/elegant-character-card)

## 离线编辑器

1. 点 **导入文件** 选择角色卡 PNG 或 JSON，或点 **新建空卡**。
2. 在 **角色卡** 中修改设定和开场白。**世界书**、**正则脚本** 和 **酒馆助手** 各有独立编辑页。
3. 打开 **转换与导出**，勾选 **角色卡 PNG** 或 **酒馆兼容 JSON**，点 **生成下载包**。也可以选择 **ECC 仓库 ZIP**，解压后进入含 `_metadata.yaml` 的目录运行 `ecc build -f png`。

浏览器会在本机保存草稿。恢复草稿后若要沿用原图，请在导出页点 **选择 PNG 底图**，重新选取原卡。

## 在 Termux 安装或升级 ecc

把程序装到 `$PREFIX/opt/ecc`，让日常命令 `$PREFIX/bin/ecc` 始终指向这里。**首次安装或迁移旧入口时做完三步，以后升级只需重复第 1、3 步。**

[复制 AI 安装或升级提示词](#让-ai-帮你安装或升级)

### 1. 下载并安装指定版本

需要 Node.js 20+、npm 和 curl。缺少工具时可运行 `pkg install nodejs-lts npm curl`。升级时从 [Releases](https://github.com/KelliCelia56/elegant-character-card/releases) 选择正式版，把第一行的版本号改成目标版本，省略开头的 `v`。

```sh
version=0.2.0
file="elegant-character-card-$version.tgz"
cd "$HOME" &&
curl -fL --retry 3 -o "$file" \
  "https://github.com/KelliCelia56/elegant-character-card/releases/download/v$version/$file" &&
npm install -g --prefix "$PREFIX/opt/ecc" --offline --no-audit --no-fund "./$file" &&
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

先核对手写脚本中的路径或旧链接的目标。**确认入口属于旧 ECC 后**，在第 1 步的同一终端运行下方命令。它会核对版本、备份原入口，再切换到新链接。若脚本中使用了其他路径，请按实际情况调整检查条件。

```sh
(
  set -u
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
"$SHELL" -ic 'command -v ecc; ecc --version'
```

直接输入 `ecc` 应显示帮助。当前终端和新开的交互式 shell 都应命中 `$PREFIX/bin/ecc`，版本均为目标版本。软链接最终应指向 `$PREFIX/opt/ecc/lib/node_modules/elegant-character-card/dist/cli/index.js`。

若仍显示旧版，用 `type -a ecc` 排查同名别名、函数和 PATH 顺序，检查 `~/.bashrc` 或 `~/.zshrc`，修正后重开终端再验证。

首次访问手机文件时，执行 `termux-setup-storage` 并授权。将角色卡放在共享存储中，方便 MT 管理器直接编辑。

### 让 AI 帮你安装或升级

把对应的提示词发给能操作你设备终端的 AI。

<details>
<summary>首次安装 v0.2.0 的 AI 提示词</summary>

```text
请在我的 Termux 中安装 Elegant Character Card 0.2.0。

1. 检查 Node.js 20+、npm 和 curl，只补装缺少的工具。
   用 type -a ecc、command -v ecc 和 ls -ld "$PREFIX/bin/ecc" 检查已有命令。
2. 下载到 Termux 主目录，核对 SHA-256 后再安装。
   https://github.com/KelliCelia56/elegant-character-card/releases/download/v0.2.0/elegant-character-card-0.2.0.tgz
   279c6bab7ae0393049401a1c17309b2ba9612f0494b352e61715d7f4e93a904e
3. 用 npm install -g --prefix "$PREFIX/opt/ecc" --offline 安装下载的本地 .tgz。
   确认 "$PREFIX/opt/ecc/bin/ecc" --version 输出 0.2.0。
4. 将 "$PREFIX/bin/ecc" 链接到 ../opt/ecc/bin/ecc。已有正确链接就复用。
   若是旧 ECC 手写脚本或旧 ECC 链接，先备份入口本身再切换。归属不明时先问我。
   如果全局包和长命令的旧链接报 Permission denied，保留它们并继续用独立目录。
5. 在当前终端执行 hash -r、command -v ecc、ecc --version 和 ecc --help。
   再用 "$SHELL" -ic 'command -v ecc; ecc --version; ecc --help' 验证新终端。
   两处都应经由 "$PREFIX/bin/ecc" 启动独立目录中的 0.2.0。
   若仍命中旧版，排查别名、函数、PATH 和启动文件，修好后复测。
保留我的角色卡、备份和源码，告诉我安装路径、备份位置和验证结果。
```

</details>

<details>
<summary>升级到最新正式版的 AI 提示词</summary>

```text
请把我的 Termux 日常命令 ecc 升级到本仓库的最新正式版。
https://github.com/KelliCelia56/elegant-character-card/releases/latest

1. 记录 type -a ecc、command -v ecc、readlink -f "$PREFIX/bin/ecc" 和 ecc --version 的结果。
   检查 Node.js 20+ 和 npm。保留可回退的旧版安装包或副本。
2. 下载该 Release 的 elegant-character-card-<版本号>.tgz，核对 SHA-256。
   用 npm install -g --prefix "$PREFIX/opt/ecc" --offline 安装本地包。
   用 "$PREFIX/opt/ecc/bin/ecc" --version 核对目标版本。
3. 复用 "$PREFIX/bin/ecc" 到 ../opt/ecc/bin/ecc 的软链接。缺失时补建。
   若是调用旧 ECC 的手写脚本或链接，先备份入口本身再切换。归属不明时先问我。
   若旧全局包或长命令的软链接无法移动，保留它们，继续使用独立目录。
4. 当前终端执行 hash -r，检查 command -v ecc、ecc --version 和 ecc --help。
   再用 "$SHELL" -ic 'command -v ecc; ecc --version; ecc --help' 验证新终端。
   若仍命中旧版，排查别名、函数、PATH 顺序和启动文件，修复后复测。
   确认两处直接输入 ecc 都经由 "$PREFIX/bin/ecc" 运行独立目录中的目标版本。
保留我的角色卡、备份和源码，报告升级前后的版本、实际路径和备份位置。
```

</details>

## 用 Termux 和 MT 管理器修改角色卡

### 1. 在 Termux 拆卡

在 Termux 进入角色卡所在目录。示例卡 `Mira.png` 的角色名是 Mira，拆分后会生成 `Mira/`，底图保存在 `Mira/character.png`。

```sh
ecc repo Mira.png
```

<img src="./docs/images/termux-repo.png" width="640" alt="Termux 执行 ecc repo Mira.png，生成 Mira 目录">

### 2. 在 MT 管理器编辑

左侧打开 `Mira/`，右侧进入 `world_book/entries/`。以“雾港灯塔”为例，改正文就打开 `0_雾港灯塔.md`，改触发词或插入位置就打开同名的 `.yaml`。

<img src="./docs/images/mt-files.png" width="560" alt="MT 管理器双栏显示角色目录和世界书条目，每条都有同名的 Markdown 与 YAML 文件">

开场白在 `message/0.md`，备选开场白从 `1.md` 开始。MT 管理器生成的 `0.md.bak` 可以留在原处，校验和打包时会提示警告并跳过它。`.md` 文件仍需用数字命名。

<img src="./docs/images/mt-greeting.png" width="640" alt="MT 管理器打开 0.md，开场白以 Mira 和灯塔的场景开头">

### 3. 回到 Termux 检查并打包

在角色目录中，先用 `validate` 校验文件格式，再用 `lint` 检查条目和脚本。`-o` 填写不含扩展名的路径，生成的 `Mira2.png` 与原卡放在一起，可直接导入 SillyTavern。

```sh
cd Mira
ecc validate .
ecc lint .
ecc build -f png -o ../Mira2
```

<img src="./docs/images/termux-build.png" width="640" alt="Termux 中 lint 通过，build 使用仓库底图生成 Mira2.png">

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

字段说明见[角色卡仓库文档](./src/docs/README.md)和[独立世界书文档](./src/docs/worldBook/README.md)，拆卡时也会复制到生成目录的 `docs/` 下。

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

在 Termux 中已有日常命令时，`npm run link` 可能与旧软链接冲突。完成 `npm ci` 后，改用 `npm run build` 和 `npm pack`，按第 1 步将本地 TGZ 装到 `$PREFIX/opt/ecc`，再验证 `ecc`。
