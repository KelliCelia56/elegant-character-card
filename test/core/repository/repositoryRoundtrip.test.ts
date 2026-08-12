import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";
import YAML from "yaml";

import { CharacterCardV3Schema } from "../../../src/core/models/cardSchemas.js";
import { rebuildCard } from "../../../src/core/repository/rebuild.js";
import { repositorize } from "../../../src/core/repository/repositorize.js";

const tempDirs: string[] = [];
let originalCwd = process.cwd();

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "card-forge-repo-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  process.chdir(originalCwd);
  await Promise.all(
    tempDirs.splice(0).map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
});

describe("repositorize + rebuildCard", () => {
  it("应支持配置驱动拆分并可回建为等价 V3 数据", async () => {
    const card = CharacterCardV3Schema.parse({
      spec: "chara_card_v3",
      spec_version: "3.0",
      data: {
        name: "测试角色/1",
        description: "角色描述",
        creator: "tester",
        character_version: "1.2.3",
        mes_example: "示例消息",
        system_prompt: "系统提示",
        post_history_instructions: "后置指令",
        personality: "冷静",
        scenario: "未来都市",
        creator_notes: "创作备注",
        message: [
          "你好",
          "你好 1",
          "你好 2",
          "你好 3",
          "你好 4",
          "你好 5",
          "你好 6",
          "你好 7",
          "你好 8",
          "你好 9",
          "你好 10",
          "你好 11",
          "你好 12",
        ],
        group_only_greetings: ["群聊你好"],
        tags: ["tag1", "tag2"],
        source: ["https://example.com"],
        assets: [
          {
            type: "icon",
            uri: "ccdefault:",
            name: "main",
            ext: "png",
          },
        ],
        creator_notes_multilingual: {
          en: "note",
          zh: "备注",
        },
        extensions: {
          // 酒馆助手脚本统一走新版字段 tavern_helper.scripts（JSON 目录拆分）；
          // 旧字段 TavernHelper_scripts 已不再默认拆分（历史遗留，插件会迁移到新字段）
          regex_scripts: [
            // 仓库内采用 friendly（clean）格式，对齐 st-api-wrapper docs/regexScript/get.md
            // 参考样例：测试文件夹/.../extensions/regex_scripts/1_正则脚本1.yaml
            {
              id: "aebf48a0-4573-40f0-bca4-f1fb2a05ceec",
              name: "正则脚本1",
              enabled: true,
              findRegex: "查找1",
              replaceRegex: "替换为1",
              trimRegex: [],
              targets: ["userInput"],
              view: ["user"],
              runOnEdit: true,
              macroMode: "none",
              minDepth: null,
              maxDepth: null,
              // file_pattern: "{idx}_{name}.yaml" → "1_正则脚本1.yaml"
              _filename: "1_正则脚本1",
            },
          ],
          // 酒馆助手新版字段：scripts 走「YAML 元数据 + JS 内容」拆分
          // （extensions/tavern_helper/scripts/{idx}_{name}.yaml + 同 basename .js），
          // 文件夹内嵌套脚本 content 拆为 {文件夹basename}_{idx}_{name}.js 并在 YAML 写引用；
          // variables 保留内联；_filename 为 dump/load 通道字段
          tavern_helper: {
            scripts: [
              {
                type: "script",
                enabled: true,
                name: "tavern-new-script",
                id: "new-1111-2222-3333-4444-555555555555",
                // 多行 JS + 引号/反引号/中文：验证原始字节无损（不再被 JSON 转义）
                content:
                  "const msg = `你好\n世界`;\n// \"quoted\"\nif (x) { console.log(msg); }",
                info: "",
                button: { enabled: true, buttons: [] },
                data: {},
                export_with: { data: true, button: true },
                _filename: "1_tavern-new-script",
              },
              {
                type: "folder",
                enabled: true,
                name: "工具",
                id: "folder-new-1",
                icon: "🔧",
                color: "#ffffff",
                scripts: [
                  {
                    type: "script",
                    enabled: true,
                    name: "子脚本",
                    id: "new-2222-3333-4444-5555-666666666666",
                    content: "alert('子')",
                    info: "",
                    button: { enabled: true, buttons: [] },
                    data: {},
                    export_with: { data: true, button: true },
                  },
                ],
                _filename: "2_工具",
              },
            ],
            variables: { foo: "bar" },
          },
        },
        world_book: {
          name: "Lorebook",
          entries: [
            {
              index: 7,
              name: "city",
              content: "设定条目",
              enabled: true,
              activationMode: "keyword",
              key: ["城市"],
              secondaryKey: [],
              selectiveLogic: "andAny",
              role: null,
              caseSensitive: null,
              excludeRecursion: false,
              preventRecursion: false,
              probability: 100,
              position: "beforeChar",
              order: 1,
              depth: 4,
              path_chain: "设定/组织",
              other: {},
              _filename: "7_city",
            },
            {
              index: 8,
              name: "rule",
              content: "规则条目",
              enabled: true,
              activationMode: "always",
              key: [],
              secondaryKey: [],
              selectiveLogic: "andAny",
              role: null,
              caseSensitive: null,
              excludeRecursion: false,
              preventRecursion: false,
              probability: 100,
              position: "beforeChar",
              order: 2,
              depth: 4,
              path_chain: "",
              other: {},
              _filename: "8_rule",
            },
          ],
          folder_paths: ["人物", "设定", "设定/空目录", "设定/组织"],
        },
      },
    });

    const dir = await createTempDir();
    originalCwd = process.cwd();
    process.chdir(dir);

    const repoPath = await repositorize(card);

    expect(repoPath).toBe("测试角色_1");
    expect(existsSync(path.join(repoPath, "_metadata.yaml"))).toBe(true);
    expect(existsSync(path.join(repoPath, "description.md"))).toBe(true);
    expect(existsSync(path.join(repoPath, "message", "0.md"))).toBe(true);
    expect(existsSync(path.join(repoPath, "message", "10.md"))).toBe(true);
    expect(existsSync(path.join(repoPath, "group_only_greetings", "1.md"))).toBe(true);
    expect(existsSync(path.join(repoPath, "assets", "main_icon.yaml"))).toBe(true);

    const regexScripts = await readdir(
      path.join(repoPath, "extensions", "regex_scripts"),
    );
    expect(regexScripts.some((name) => name === "1_正则脚本1.yaml")).toBe(true);
    // tavern_helper.scripts：每条脚本拆为 YAML 元数据 + 同 basename 的 .js 内容文件；
    // 文件夹内嵌套脚本 content 拆为 {文件夹basename}_{idx}_{name}.js 并在 YAML 中写引用
    const tavernHelperScripts = await readdir(
      path.join(repoPath, "extensions", "tavern_helper", "scripts"),
    );
    expect(tavernHelperScripts.some((name) => name === "1_tavern-new-script.yaml")).toBe(true);
    expect(tavernHelperScripts.some((name) => name === "1_tavern-new-script.js")).toBe(true);
    expect(tavernHelperScripts.some((name) => name === "2_工具.yaml")).toBe(true);
    expect(tavernHelperScripts.some((name) => name === "2_工具_1_子脚本.js")).toBe(true);

    // 顶层脚本：YAML 不含 content 字段
    const tavernScriptYaml = YAML.parse(
      await readFile(
        path.join(repoPath, "extensions", "tavern_helper", "scripts", "1_tavern-new-script.yaml"),
        "utf-8",
      ),
    ) as Record<string, unknown>;
    expect("content" in tavernScriptYaml).toBe(false);
    expect(tavernScriptYaml.name).toBe("tavern-new-script");

    // 顶层脚本：.js 文件为原始字节（多行/引号/反引号不被转义）
    const tavernScriptJs = await readFile(
      path.join(repoPath, "extensions", "tavern_helper", "scripts", "1_tavern-new-script.js"),
      "utf-8",
    );
    expect(tavernScriptJs).toBe(
      "const msg = `你好\n世界`;\n// \"quoted\"\nif (x) { console.log(msg); }",
    );

    // 文件夹：YAML 内嵌套脚本 content 为 .js 文件引用
    const tavernFolderYaml = YAML.parse(
      await readFile(
        path.join(repoPath, "extensions", "tavern_helper", "scripts", "2_工具.yaml"),
        "utf-8",
      ),
    ) as Record<string, unknown>;
    const nestedScript = (tavernFolderYaml.scripts as Record<string, unknown>[])[0];
    expect(nestedScript.content).toBe("2_工具_1_子脚本.js");
    expect(
      await readFile(
        path.join(repoPath, "extensions", "tavern_helper", "scripts", "2_工具_1_子脚本.js"),
        "utf-8",
      ),
    ).toBe("alert('子')");
    expect(
      existsSync(path.join(repoPath, "world_book", "entries", "设定", "组织", "7_city.yaml")),
    ).toBe(true);
    expect(
      existsSync(path.join(repoPath, "world_book", "entries", "设定", "组织", "7_city.md")),
    ).toBe(true);
    expect(existsSync(path.join(repoPath, "world_book", "entries", "8_rule.yaml"))).toBe(true);
    expect(
      existsSync(path.join(repoPath, "world_book", "entries", "人物")),
    ).toBe(true);
    expect(existsSync(path.join(repoPath, "world_book", "entries", "设定", "空目录"))).toBe(true);

    const entryYaml = await readFile(
      path.join(repoPath, "world_book", "entries", "设定", "组织", "7_city.yaml"),
      "utf-8",
    );
    const entryObject = YAML.parse(entryYaml) as Record<string, unknown>;
    expect("content" in entryObject).toBe(false);


    const rebuilt = await rebuildCard(repoPath);

    expect(rebuilt).toEqual(card);
  });
});
