# Elegant Character Card（优美角色卡）

`ecc` 把 SillyTavern 角色卡拆成 Markdown、YAML 和脚本文件。你可以单独改一句开场白、一条世界书设定或一段脚本，再打包成 PNG 或 JSON 导回酒馆。

## 离线编辑器

下载 [ECC 文件工坊](./src/ecc-studio.html) 的 HTML 原文件，用手机或电脑浏览器打开即可离线编辑。构建后也可直接打开 `dist/ecc-studio.html`。

1. 点 **导入文件** 选择角色卡 PNG 或 JSON，或点 **新建空卡**。
2. 在 **角色卡** 中修改设定和开场白。**世界书**、**正则脚本** 和 **酒馆助手** 各有独立编辑页。
3. 打开 **转换与导出**，勾选 **角色卡 PNG** 或 **酒馆兼容 JSON**，点 **生成下载包**。也可以选择 **ECC 仓库 ZIP**，解压后进入含 `_metadata.yaml` 的目录运行 `ecc build -f png`。

浏览器会在本机保存草稿。恢复草稿后若要沿用原图，请在导出页点 **选择 PNG 底图**，重新选取原卡。

## 从源码安装 CLI

需要 Node.js 20+ 和 Git。[原项目](https://github.com/Lianues/elegant-character-card)和本分支的包版本均为 `0.1.9`。要使用本分支新增的命令，请从本仓库安装。

Android 用户先在 Termux 运行 `pkg install nodejs-lts git` 和 `termux-setup-storage`，授权后把角色卡放在共享存储中。

```sh
cd ~
git clone https://github.com/KelliCelia56/elegant-character-card.git
cd elegant-character-card
npm ci
npm run link
ecc --help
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

## 相比上游 0.1.9 的改进

- 导入 **V2 角色卡**时会保留开场白、备选问候和内嵌世界书。缺少 ID 的条目按顺序编号，避免拆分时互相覆盖。
- **`ecc validate`** 可直接检查角色卡或世界书目录，YAML 解析错误会标出文件和行列。**`ecc lint`** 检查世界书索引、空关键词、空正文和正则脚本重名等问题。
- **酒馆助手脚本**拆到 `extensions/tavern_helper/scripts/`，配置存为 YAML，源码存为 JS。支持嵌套文件夹，也能读回早期版本拆出的 JSON 脚本。
- 构建时自动补齐**世界书绑定**。如果 `extensions.world` 为空，`ecc` 会填入内嵌世界书名。条目中的第三方扩展字段也会随卡导出。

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
