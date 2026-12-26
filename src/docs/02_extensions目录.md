# 02 · `extensions/` 角色级扩展

`extensions/_metadata.yaml` 对应酒馆角色卡 `data.extensions`，存放 SillyTavern 本身或社区插件给角色挂的"扩展属性"。

## 1. 典型示例

```yaml
talkativeness: "0.5"          # 健谈度（影响群聊抢话）
fav: false                    # 是否标星收藏
world: 示例世界书      # 关联的世界书名称
depth_prompt:
  prompt: ""
  depth: 4
  role: system
```

## 2. 字段说明

`extensions` 没有固定 schema，**任何字段都可以加**——SillyTavern 会原样回写。下面列出最常用的：

| 字段 | 类型 | 含义 | 备注 |
|---|---|---|---|
| `talkativeness` | 字符串数字（如 `"0.5"`） | 健谈度（0~1） | 群聊抢话权重 |
| `fav` | 布尔 | 是否收藏 | 角色列表星标 |
| `world` | 字符串 | 关联的独立世界书名 | 与 `data.world_book` 不同：这是引用一个**外部全局世界书** |
| `depth_prompt` | 对象 | 固定深度系统提示 | `prompt / depth / role` |
| `depth_prompt.prompt` | 字符串 | 提示内容 | |
| `depth_prompt.depth` | 整数 | 注入深度 | 默认 4 |
| `depth_prompt.role` | `system / user / model` | 角色 | |

## 3. 添加自定义扩展字段

如果你装了第三方扩展（如某些角色卡分组、心情系统等），它们写入 `extensions` 时会出现自定义键，比如：

```yaml
talkativeness: "0.5"
fav: false
world: 我的世界书
my_plugin_settings:
  enabled: true
  weights:
    a: 0.3
    b: 0.7
```

`build` 会**原样保留**所有字段并写回 `data.extensions`，不需要在本项目里注册。

## 4. 与 `world` 字段的区别

容易混淆的两个概念：

| 字段 | 数据所在 | 用途 |
|---|---|---|
| `data.world_book`（→ 仓库 `world_book/` 目录） | 角色卡**内嵌**世界书 | 跟着角色卡一起分享 |
| `data.extensions.world`（→ 本文件） | 一个字符串 | 引用 SillyTavern 全局世界书库里的某本书的名称 |

通常两者只用一个；如果一个角色既有内嵌也指向外部，`build` 会两个都保留。

## 5. `extensions/regex_scripts/` 正则脚本

`extensions/regex_scripts/` 下每个 `.yaml` 对应一条角色级正则脚本。

仓库内采用**友好格式**（对齐 ST API `regexScript.get`），`build` 时会自动转换回酒馆原生字段（`scriptName` / `disabled` / `placement` / `substituteRegex` / `markdownOnly` / `promptOnly` / `trimStrings`）。

### 字段说明

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 唯一标识符（UUID）。 |
| `name` | string | 脚本名称（对应原始 `scriptName`）。 |
| `enabled` | boolean | 是否启用（与原始 `disabled` 相反）。 |
| `findRegex` | string | 查找正则。 |
| `replaceRegex` | string | 替换文本（对应原始 `replaceString`）。 |
| `trimRegex` | string[] | 修剪文本列表（对应原始 `trimStrings`）。 |
| `targets` | (string \| number)[] | 作用位置：`userInput` / `aiOutput` / `slashCommands` / `worldBook` / `reasoning`（原 `placement` 数字 1/2/3/5/6）。未知位置保留原数字和顺序。 |
| `view` | string[] | 视图过滤：`user`（仅显示，对应 `markdownOnly`）/ `model`（仅发送 AI，对应 `promptOnly`）。空表示全部生效。 |
| `runOnEdit` | boolean | 是否在编辑时运行。 |
| `macroMode` | string \| number | 宏替换模式：`none` / `raw` / `escaped`（对应原 `substituteRegex` 0/1/2）。未知模式保留原数字。 |
| `minDepth` | number \| null | 最小深度。 |
| `maxDepth` | number \| null | 最大深度。 |
| `other` | object | （可选）兜底容器，保留原生 yaml 中其它未识别字段，保证无损往返。 |

### 示例

```yaml
id: 1a28a631-1b9b-4aa8-93a9-caae98801498
name: 去除变量更新
enabled: true
findRegex: /<UpdateVariable>[\s\S]*?</UpdateVariable>/gm
replaceRegex: ""
trimRegex: []
targets:
  - aiOutput
view:
  - user
  - model
runOnEdit: true
macroMode: none
minDepth: null
maxDepth: null
```

### 单独导出酒馆正则 JSON

在仓库根目录用 `.` 表示当前仓库。也可以把 `.` 换成仓库路径、角色卡 PNG 或角色卡 JSON。自定义仓库需要沿用建仓时的 `-c` 配置。通过 `ecc repo --split-inline-images` 拆出的图片会从当前仓库回填。

```sh
ecc regex export . --single 2 -o 状态栏.json
ecc regex export . --split -o 全部正则
ecc regex export . --merge -o 全部正则.json
ecc regex export . --split --select 1,3 -o 部分正则
ecc regex export . --merge --select 1,3 -o 部分正则.json
ecc regex export . --merge -c ../自定义.yaml -o 自定义正则.json
```

| 模式 | 输出内容 | 省略 `-o` 时的路径 |
| --- | --- | --- |
| `--single 2` | 第 2 条脚本对象 | `序号_脚本名.json` |
| `--split` | 目录内每个文件一个脚本对象 | `角色名_正则/` |
| `--merge` | 按执行顺序排列的脚本对象数组，单条时也是数组 | `角色名_正则.json` |

三种模式任选一种。`--select` 适用于逐条和合并导出，省略时包含全部脚本。序号从 1 开始，按实际列表计算。例如仓库文件为 `2_甲.yaml`、`10_乙.yaml` 时，`--single 2` 选中乙。序号不能重复或越界。逐条文件名保留原序号并按总数补零，过滤路径分隔符等特殊字符。遇到目标文件已存在时，请换一个输出位置。

独立文件直接包含 `scriptName`、`placement`、`replaceString`、`disabled` 等酒馆原生字段。`other` 中的扩展字段会还原到脚本对象上。不会添加角色卡外层、`contributors` 或仓库的 `_filename`。合并只将对象放入数组，各条脚本的捕获组、宏、HTML 和换行相互独立。

在 ECC 文件工坊中，**正则脚本** 页只导出勾选项，**转换与导出** 页的两个正则选项始终导出全部。多个文件会打包为 ZIP，解压后可用 **导入 JSON / HTML** 逐个导入。合并数组可以直接导入。

## 6. `extensions/tavern_helper/` 酒馆助手脚本（JS-Slash-Runner）

`extensions/tavern_helper/_metadata.yaml` 中 `scripts` 字段是路径标记，指向 `scripts/` 目录；`variables` 等其他子字段保留内联。

**每条脚本拆成两个同 basename 的文件**（不再是一个 JSON）：

| 文件 | 内容 |
|---|---|
| `scripts/{idx}_{name}.yaml` | 元数据：`type / enabled / name / id / info / button / data / export_with`（**不含 `content`**） |
| `scripts/{idx}_{name}.js` | 原始脚本内容，**无 JSON 转义**（换行、引号、反引号原样保留），可直接阅读/修改 |

`build` 时自动把 `.js` 内容回填进 `content` 字段，重建出与原始卡等价的脚本。

### 文件夹（`type: folder`）

文件夹元素同样落在单个 `.yaml`（含 `icon / color / scripts` 嵌套数组），但**嵌套脚本的 content 也会被拆分**：

- 嵌套脚本 content → `scripts/{文件夹basename}_{idx}_{name}.js`
- 文件夹 `.yaml` 中嵌套脚本的 `content` 字段保留**文件名引用**（如 `content: 1_工具_1_子脚本.js`），`build` 时按引用回填

### 示例

`1_打招呼.yaml`：

```yaml
type: script
enabled: true
name: 打招呼
id: 11111111-2222-3333-4444-555555555555
info: 测试脚本
button:
  enabled: false
  buttons:
    - name: 运行
      visible: true
data:
  key: value
export_with:
  data: true
  button: true
```

`1_打招呼.js`：

```js
const msg = `你好
世界`;
// 引号、反引号、换行都无需转义
console.log(msg);
```

### 注意事项

- 若在 `.yaml` 里直接把脚本内容写进 `content` 字段（不是 `.js` 文件名引用），`build` 会**原样保留**该内联内容，不强制拆分。
- 旧版仓库的 `scripts/*.json`（单 JSON 文件格式）仍可被 `build` 读取（自动迁移），下次 `ecc repo` 时会落盘为新格式。
