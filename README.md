# Elegant Character Card（优美角色卡）

用 `ecc` 把 SillyTavern 角色卡拆成文件，改完开场白、世界书或脚本，再打包成 PNG 或 JSON 导回酒馆。

[下载离线编辑器](https://github.com/KelliCelia56/elegant-character-card/releases/download/v0.2.0/ecc-studio.html) · [让 AI 安装或升级](#让-ai-帮你安装或升级) · [手机拆卡示例](#用-termux-和-mt-管理器修改角色卡) · [更新日志](https://github.com/KelliCelia56/elegant-character-card/blob/main/CHANGELOG.md)

## 安装或升级

需要 Node.js 20+ 和 npm。手机上请在普通 Termux 窗口运行，缺少工具时先执行 `pkg install nodejs-lts npm`。

```sh
npm install -g @kellicelia56/ecc@latest
ecc --version
```

升级时重复第一行。[npm 包](https://www.npmjs.com/package/@kellicelia56/ecc) · [Termux 三处实测与 3080 一次性修复](https://github.com/KelliCelia56/elegant-character-card/blob/main/docs/termux.md)

## 让 AI 帮你安装或升级

<details>
<summary>复制给能操作普通 Termux 和两个 Agent 的 AI</summary>

```text
请在手机普通 Termux 中安装或升级 ECC。确保有 Node.js 20+ 和 npm，升级前记录当前版本。
npm install -g @kellicelia56/ecc@latest

请在普通 Termux、dsh（3080）、dsh-ubuntu（3081）三个实际会话中分别执行，两个 Agent 各用自己的 Shell。
command -v ecc && readlink -f "$(command -v ecc)" && ecc --version && ecc --help
echo "退出码 $?"

用 npm view @kellicelia56/ecc@latest version 核对目标版本，逐处报告路径、版本、帮助是否正常和退出码。
无法进入的会话标为未验证。遇到问题按指南排查，修复后复测三处。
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
