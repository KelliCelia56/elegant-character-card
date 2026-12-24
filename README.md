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

## 在 Termux 安装命令行工具

首次安装先运行 `pkg install nodejs-lts npm curl`。已有 Node.js 20+、npm 和 curl 的用户可以直接运行下面的命令。下载完成后，npm 可以离线安装。

```sh
cd ~
curl -fL --retry 3 -o elegant-character-card-0.2.0.tgz \
  https://github.com/KelliCelia56/elegant-character-card/releases/download/v0.2.0/elegant-character-card-0.2.0.tgz &&
npm install -g --offline --no-audit --no-fund ./elegant-character-card-0.2.0.tgz
ecc --version
```

看到 `0.2.0` 即安装成功。若已用浏览器下载 TGZ 并放在手机的 Download 目录，可在授权共享存储后运行 `npm install -g --offline ~/storage/downloads/elegant-character-card-0.2.0.tgz`。

第一次用 Termux 访问手机文件时，执行 `termux-setup-storage` 并授权。角色卡放在共享存储中，方便 MT 管理器直接编辑。

### 让 AI 帮你安装

把下面这段话发给能操作你设备终端的 AI。

```text
请在我的 Termux 中安装 Elegant Character Card 0.2.0。先检查 Node.js（需 20+）、npm、curl 和现有 ecc 命令的位置，只补装缺少的工具。
从本项目 GitHub Release 下载这个安装包到 Termux 主目录：
https://github.com/KelliCelia56/elegant-character-card/releases/download/v0.2.0/elegant-character-card-0.2.0.tgz
用 npm install -g --offline 安装下载的本地 .tgz 文件。如果已有手写启动脚本或其他同名命令，请保留它，遇到冲突先告诉我。
安装后运行 command -v ecc、ecc --version 和 ecc --help，确认版本为 0.2.0，并告诉我安装路径和验证结果。请保留我的角色卡和备份文件。
```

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

需要 Node.js 20+、npm 和 Git。在 Termux 中将源码放在主目录下。

```sh
cd ~
git clone https://github.com/KelliCelia56/elegant-character-card.git
cd elegant-character-card
npm ci
npm run link
ecc --help
```
