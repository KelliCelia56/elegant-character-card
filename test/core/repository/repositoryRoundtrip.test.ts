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
          // 卡内 TavernHelper_scripts 为酒馆旧格式数组：脚本为包装形态
          // {type:'script', value: ScriptData}，文件夹为 {type:'folder',...,value:[...]}。
          // repo 拆分时转新格式 JSON（extensions/TavernHelperScripts/*.json），
          // build 时还原回旧格式；_filename 属 dump/load 通道字段，fixture 不带。
          TavernHelper_scripts: [
            {
              type: "script",
              value: {
                enabled: true,
                name: "script-one",
                id: "11111111-2222-3333-4444-555555555555",
                content: "console.log('hello')",
                info: "测试脚本",
                buttons: [{ name: "按钮一", visible: true }],
                data: { foo: "bar" },
              },
            },
            {
              type: "folder",
              id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
              name: "脚本文件夹",
              icon: "fa-solid fa-folder",
              color: "#ff0000",
              value: [
                {
                  enabled: false,
                  name: "script-two",
                  id: "22222222-3333-4444-5555-666666666666",
                  content: "alert(1)",
                  info: "文件夹内脚本",
                  buttons: [],
                  data: {},
                },
              ],
            },
          ],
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
    // TavernHelper_scripts 以新格式 JSON 落盘（供酒馆助手插件直接导入）
    const tavernHelperScripts = await readdir(
      path.join(repoPath, "extensions", "TavernHelperScripts"),
    );
    expect(tavernHelperScripts.some((name) => name === "01_script-one.json")).toBe(true);
    expect(tavernHelperScripts.some((name) => name === "02_脚本文件夹.json")).toBe(true);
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
