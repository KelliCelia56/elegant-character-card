# Elegant Character Card（优美角色卡）

用 `ecc` 把 SillyTavern 角色卡拆成文件，改完开场白、世界书或脚本，再打包成 PNG 或 JSON 导回酒馆。

[下载离线编辑器](https://github.com/KelliCelia56/elegant-character-card/releases/download/v0.2.0/ecc-studio.html) · [让 AI 安装或升级](#让-ai-帮你安装或升级) · [手机拆卡示例](#用-termux-和-mt-管理器修改角色卡) · [更新日志](https://github.com/KelliCelia56/elegant-character-card/blob/main/CHANGELOG.md)

## 安装或升级

CLI 需要 Node.js 20+ 和 npm。安装包为 [@kellicelia56/ecc](https://www.npmjs.com/package/@kellicelia56/ecc)，日常命令是 `ecc`。

### 电脑

若全局安装过旧包 `elegant-character-card`，先用 `npm ls -g --depth=0` 核对来源。确认已备份后，运行 `npm uninstall -g elegant-character-card` 再装新包。

```sh
npm install -g @kellicelia56/ecc@latest
ecc --version
```

### 在 Termux 安装或升级 ecc

缺少工具时运行 `pkg install nodejs-lts npm termux-tools`。用过旧版 `.tgz`、手写启动脚本或遇到 `EEXIST` 时，先看[旧版迁移指南](https://github.com/KelliCelia56/elegant-character-card/blob/main/docs/termux.md)。

每次安装或升级后都要运行 `termux-fix-shebang`，这样手机 Agent 也能直接调用 `ecc`。可整段复制运行。

```sh
(
  dest="$PREFIX/opt/ecc"
  bin="$PREFIX/bin/ecc"
  npm install -g --prefix "$dest" @kellicelia56/ecc@latest &&
  termux-fix-shebang "$dest/bin/ecc" || exit 1
  if [ ! -e "$bin" ] && [ ! -L "$bin" ]; then
    ln -s ../opt/ecc/bin/ecc "$bin" || exit 1
  fi
  if ! test "$bin" -ef "$dest/bin/ecc"; then
    echo "入口冲突，请查看迁移指南"
    exit 1
  fi
) &&
hash -r &&
command -v ecc &&
ecc --version &&
env -u LD_PRELOAD ecc --version
```

日常入口应为 `$PREFIX/bin/ecc`，两次版本号应一致。[入口冲突、Agent 启动失败与离线安装](https://github.com/KelliCelia56/elegant-character-card/blob/main/docs/termux.md)

## 让 AI 帮你安装或升级

将对应提示词复制给能操作手机终端的 AI。[离线安装提示词](https://github.com/KelliCelia56/elegant-character-card/blob/main/docs/termux.md#离线安装-v020)

<details>
<summary>首次安装 · Termux</summary>

```text
请在手机原生 Termux 中安装 @kellicelia56/ecc，让我和 Agent 都能直接输入 ecc。
1. 检查 Node.js 20+、npm 和 termux-fix-shebang，只补装缺少的工具。
   用 type -a ecc 和 ls -ld "$PREFIX/bin/ecc" "$PREFIX/opt/ecc" 检查旧安装。
   发现旧 ECC 时改走文末指南的迁移流程。归属不明的同名命令先问我。
2. 用 npm view @kellicelia56/ecc@latest version --registry=https://registry.npmjs.org/ 查版本，再执行
   npm install -g --prefix "$PREFIX/opt/ecc" @kellicelia56/ecc@latest
   termux-fix-shebang "$PREFIX/opt/ecc/bin/ecc"
   入口缺失时执行 ln -s ../opt/ecc/bin/ecc "$PREFIX/bin/ecc"，已有正确链接就复用。
3. 执行 hash -r，在当前和新开的交互式 shell 中检查 command -v ecc、ecc --version、ecc --help。
   验证 env -u LD_PRELOAD ecc --version。若能操作 dsh 和 dsh-ubuntu，也在各自会话中直接运行 ecc --version。
   核对实际包名、版本和路径，报告各项结果及备份位置。保留角色卡、源码和原有备份。
https://github.com/KelliCelia56/elegant-character-card/blob/main/docs/termux.md
```

</details>

<details>
<summary>升级 npm 版或从旧 .tgz、手写脚本迁移 · Termux</summary>

```text
请在手机原生 Termux 中把 ecc 升级到 @kellicelia56/ecc@latest，保留角色卡、源码和回退副本。
1. 记录 type -a ecc、readlink -f "$PREFIX/bin/ecc" 和 ecc --version。
   用 npm ls -g --prefix "$PREFIX/opt/ecc" --depth=0 核对包名，检查 Node.js 20+ 和 npm。
   用 npm view @kellicelia56/ecc@latest version --registry=https://registry.npmjs.org/ 查目标版本。
   旧 .tgz 和 npm 包可能同为 0.2.0，请按包名判断是否需要迁移。
2. 已装 @kellicelia56/ecc 时先备份独立目录，再运行
   npm install -g --prefix "$PREFIX/opt/ecc" @kellicelia56/ecc@latest
   若是旧包 elegant-character-card，在同级临时目录试装，修复首行并验证后再切换，保留旧目录。
   复用 "$PREFIX/bin/ecc" 到 ../opt/ecc/bin/ecc 的链接，缺失时补建。
   手写脚本或旧链接先核实归属并备份，保留无法移动的 elegant-character-card 旧链接。
   归属不明时先问我，避免用 --force 覆盖。按文末指南处理冲突，切换失败就回退。
3. 每次安装后运行 termux-fix-shebang "$PREFIX/opt/ecc/bin/ecc"。执行 hash -r，
   在当前终端和新交互式 shell 直接运行 ecc --version、ecc --help，再验证 env -u LD_PRELOAD ecc --version。
   用 readlink -f "$(command -v ecc)" 核对最终路径含 /node_modules/@kellicelia56/ecc/。
   若可访问 dsh 和 dsh-ubuntu，请在各自会话运行 ecc --version 和 ecc --help。
   报告新旧包名、版本、路径、备份位置和实测结果。
https://github.com/KelliCelia56/elegant-character-card/blob/main/docs/termux.md
```

</details>

## 用 Termux 和 MT 管理器修改角色卡

首次使用共享存储时，运行 `termux-setup-storage` 并授权。把 `Mira.png` 放进一个空目录，在 Termux 中进入该目录。

**1. 拆卡。** 运行 `ecc repo Mira.png`。ECC 按卡内角色名创建 `Mira/`，底图保存在 `Mira/character.png`。

<img src="https://raw.githubusercontent.com/KelliCelia56/elegant-character-card/main/docs/images/termux-repo.png" width="640" alt="Termux 执行 ecc repo Mira.png，生成 Mira 目录">

**2. 改开场白。** 在 MT 管理器打开 `Mira/message/0.md`，修改并保存。备选开场白从 `1.md` 开始。MT 生成的 `0.md.bak` 会触发跳过提示，可以保留。

<img src="https://raw.githubusercontent.com/KelliCelia56/elegant-character-card/main/docs/images/mt-greeting.png" width="640" alt="MT 管理器打开 0.md，开场白以 Mira 和灯塔的场景开头">

要改世界书，在 `Mira/world_book/entries/` 中找到同名的 `.md` 和 `.yaml`。前者写正文，后者设置关键词和插入位置。

**3. 检查并导出。** 回到 Termux，在刚才的目录中运行以下命令。检查通过后，新卡 `Mira2.png` 会生成在原卡旁边，可直接导入 SillyTavern。

```sh
cd Mira &&
ecc validate . &&
ecc lint . &&
ecc build -f png -o ../Mira2
```

用 `ecc info ../Mira2.png --entries` 查看导出后的世界书条目。

## 离线编辑器

在浏览器打开 [ECC 文件工坊](https://github.com/KelliCelia56/elegant-character-card/releases/download/v0.2.0/ecc-studio.html) 的 HTML 文件即可离线编辑。

1. 点 **导入文件** 选择角色卡 PNG 或 JSON，或点 **新建空卡**。
2. 在 **角色卡** 中修改设定和开场白。**世界书**、**正则脚本** 和 **酒馆助手** 各有独立编辑页。
3. 打开 **转换与导出**，勾选 **角色卡 PNG** 或 **酒馆兼容 JSON**，点 **生成下载包**。也可以选择 **ECC 仓库 ZIP**，解压后进入含 `_metadata.yaml` 的目录运行 `ecc build -f png`。

浏览器会在本机保存草稿。恢复草稿后若要沿用原图，请在导出页点 **选择 PNG 底图**，重新选取原卡。

## 常用命令

在 `Mira/` 的上级目录运行。更多选项见 `ecc --help` 和 `ecc build --help`。

| 需求 | 命令 |
| --- | --- |
| 从空卡开始 | `ecc init Mira` |
| 提取 PNG 内的原始 JSON | `ecc extract Mira.png` |
| 从 JSON 拆卡 | `ecc repo Mira.json` |
| 导出酒馆兼容 JSON | `ecc build Mira` |
| 指定 PNG 底图 | `ecc build Mira -f png -b cover.png` |
| 拆分、重建独立世界书 | `ecc world-book repo book.json -o lore` → `ecc world-book build lore -o edited.json` |

[角色卡字段](https://github.com/KelliCelia56/elegant-character-card/blob/main/src/docs/README.md) · [独立世界书](https://github.com/KelliCelia56/elegant-character-card/blob/main/src/docs/worldBook/README.md) · [上游项目](https://github.com/Lianues/elegant-character-card)

<details>
<summary>从源码开发</summary>

```sh
git clone https://github.com/KelliCelia56/elegant-character-card.git
cd elegant-character-card
npm ci
npm run link
ecc --help
```

已有全局命令时，可跳过 `npm run link`，在 `npm ci` 后用 `npm run dev -- --help` 调试，或运行 `npm pack` 生成本地安装包。

</details>
