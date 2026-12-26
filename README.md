# Elegant Character Card（优美角色卡）

用 `ecc` 把 SillyTavern 角色卡拆成文件，改完开场白、世界书或脚本，再打包成 PNG 或 JSON 导回酒馆。

[下载离线编辑器](https://github.com/KelliCelia56/elegant-character-card/raw/refs/tags/v0.4.0/src/ecc-studio.html) · [让 AI 安装或升级](#让-ai-帮你安装或升级) · [手机拆卡示例](#用-termux-和-mt-管理器修改角色卡) · [更新日志](https://github.com/KelliCelia56/elegant-character-card/blob/main/CHANGELOG.md)

## 安装或升级

需要 Node.js 20+ 和 npm。手机上请在普通 Termux 窗口运行，缺少工具时先执行 `pkg install nodejs-lts npm`。

```sh
npm install -g @kellicelia56/ecc@latest
ecc --version
```

升级时重复第一行。可在 [npm 包页面](https://www.npmjs.com/package/@kellicelia56/ecc) 查看最新版本。

## 让 AI 帮你安装或升级

<details>
<summary>将这段提示词复制给能操作终端的 AI</summary>

```text
请在当前环境安装或升级 Elegant Character Card（ECC）。
先检查 Node.js 版本是否至少为 20，以及 npm 是否可用。如果已经安装 ECC，请记录当前版本和命令路径。

npm install -g @kellicelia56/ecc@latest
ecc --version
ecc --help
npm view @kellicelia56/ecc@latest version

请核对本地版本与 npm 最新版本，报告实际调用的 ecc 路径、版本和帮助命令的运行结果。
如果遇到同名命令或权限问题，请先查明原因，保留已有的角色卡和项目文件。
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

## 独立导出正则脚本

在角色卡或仓库的上级目录运行 `ecc regex export`。输入可以是角色卡 PNG、JSON 或 ECC 仓库目录。序号从 1 开始，按脚本实际执行顺序计算，包含停用脚本。

```sh
ecc regex export Mira --single 2 -o 状态栏.json
ecc regex export Mira.png --split -o 正则目录
ecc regex export Mira.json --merge -o 全部正则.json
ecc regex export Mira --split --select 1,3 -o 选中目录
ecc regex export Mira --merge --select 1,3 -o 部分正则.json
```

`--single` 和 `--split` 的每个文件都只含一个酒馆原生脚本对象。`--merge` 写入对象数组，只选一条也保留数组。合并时保持各条表达式、替换内容和启用状态，`--select 3,1` 仍按第 1、3 条输出。

逐条导出用原序号区分同名脚本，例如 `1_状态栏.json` 和 `3_状态栏.json`。已有同名文件时会停止导出。仓库使用自定义配置时加上 `-c 自定义.yaml`。拆出的内嵌图片会自动回填。更多示例见[正则脚本字段与导出](https://github.com/KelliCelia56/elegant-character-card/blob/v0.4.0/src/docs/02_extensions目录.md#5-extensionsregex_scripts-正则脚本)。

## 查看和替换内嵌图片

`ecc info Mira.png` 和 `ecc validate Mira.png` 会分别列出标准 `data.assets` 条目数、内嵌图片的引用数和去重数、各 MIME 类型的引用数，以及图片解码后的总大小和去重大小。PNG 还会显示 `ccv3`、`chara` 的块大小和内容是否一致。两块内容不同时 ECC 会警告，并优先读取 `ccv3`。

默认建仓保留原文。要单独编辑图片，请在空目录中拆卡。

```sh
ecc repo Mira.png --split-inline-images
ecc validate Mira
ecc build Mira -o Mira2
ecc build Mira -f png -o Mira2
```

在 `Mira/embedded_assets/manifest.yaml` 按原字段路径找到图片，用同格式新图覆盖 `images/` 下对应文件，保留文件名。相同图片只存一份，替换后所有引用一起更新。脚本可以正常编辑，保留每个占位标记即可。`validate` 和 `build` 会自动读回最新图片，生成的 JSON 或 PNG 可单独使用。旧仓库无需迁移。

支持静态 PNG、JPEG、WebP、GIF 的 Base64 Data URI。ECC 不执行脚本，也不下载远程资源。遇到无法安全拆分的拼接或转义内容，会提示位置并保留原文。详见[内嵌图片与清单](https://github.com/KelliCelia56/elegant-character-card/blob/v0.4.0/src/docs/01_仓库结构总览.md#4-内嵌图片与清单)。

## 离线编辑器

在浏览器打开 [ECC 文件工坊](https://github.com/KelliCelia56/elegant-character-card/raw/refs/tags/v0.4.0/src/ecc-studio.html) 的 HTML 文件即可离线编辑。

1. 点 **导入文件** 选择角色卡 PNG 或 JSON，或点 **新建空卡**。
2. 在 **角色卡** 中修改设定和开场白。**世界书**、**正则脚本** 和 **酒馆助手** 各有独立编辑页。
3. 打开 **转换与导出**，勾选 **角色卡 PNG** 或 **酒馆兼容 JSON**，点 **生成下载包**。也可以选择 **ECC 仓库 ZIP**，解压后进入含 `_metadata.yaml` 的目录运行 `ecc build -f png`。

只想分享几条正则时，在 **正则脚本** 页勾选脚本，点 **逐条导出** 或 **合并导出**。逐条导出多条时下载 ZIP，单条时直接下载 JSON。合并导出的 JSON 可以用 **导入 JSON / HTML** 重新导入。搜索时，**全选搜索结果** 会追加当前匹配项，**取消全选** 会清空所有勾选。

要导出全部正则，在 **转换与导出** 中勾选 **全部正则逐条导出** 或 **全部正则合并导出**。这两项始终使用完整列表，也能和角色卡一起打包下载。

浏览器会在本机保存草稿。恢复草稿后若要沿用原图，请在导出页点 **选择 PNG 底图**，重新选取原卡。

## 常用命令

在 `Mira/` 的上级目录运行。更多选项见 `ecc --help` 和 `ecc build --help`。

| 需求 | 命令 |
| --- | --- |
| 从空卡开始 | `ecc init Mira` |
| 提取 PNG 内的原始 JSON | `ecc extract Mira.png` |
| 从 JSON 拆卡 | `ecc repo Mira.json` |
| 拆卡时单独保存内嵌图片 | `ecc repo Mira.png --split-inline-images` |
| 导出酒馆兼容 JSON | `ecc build Mira` |
| 导出同时含 `ccv3` 和 `chara` 的 PNG | `ecc build Mira -f png --legacy` |
| 指定 PNG 底图 | `ecc build Mira -f png -b cover.png` |
| 单独导出正则脚本 | `ecc regex export Mira --single 2 -o 状态栏.json` |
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
