import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { loadCardFromFile } from "../../../src/core/card/loadCard.js";

describe("loadCardFromFile（真实入口，V2 自动升级 / V3 兼容路径）", () => {
  let tempDir: string | null = null;
  const originalCwd = process.cwd();

  async function writeTempJson(name: string, payload: unknown): Promise<string> {
    tempDir ??= await mkdtemp(path.join(tmpdir(), "ecc-loadcard-"));
    process.chdir(tempDir);
    const jsonPath = path.join(tempDir, name);
    await writeFile(jsonPath, JSON.stringify(payload, null, 2), "utf-8");
    return jsonPath;
  }

  afterEach(async () => {
    process.chdir(originalCwd);
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it("V2 JSON 应自动升级为 V3（message 合并、world_book 迁移、upgradedFromV2=true）", async () => {
    const jsonPath = await writeTempJson("v2-card.json", {
      spec: "chara_card_v2",
      spec_version: "2.0",
      data: {
        name: "爱丽丝",
        description: "来自 V2 的角色卡",
        creator: "tester",
        character_version: "1.0",
        mes_example: "example",
        system_prompt: "system",
        post_history_instructions: "post",
        first_mes: "你好，我是爱丽丝",
        alternate_greetings: ["嗨", "哟"],
        personality: "kind",
        scenario: "city",
        character_book: {
          name: "设定书",
          entries: [
            {
              id: 7,
              comment: "城市",
              keys: ["city", "town"],
              content: "这里是城市设定内容",
            },
          ],
        },
      },
    });

    const result = await loadCardFromFile(jsonPath);

    expect(result.source).toBe("json");
    expect(result.upgradedFromV2).toBe(true);
    expect(result.card.spec).toBe("chara_card_v3");
    // first_mes + alternate_greetings 合并为 message
    expect(result.card.data.message).toEqual(["你好，我是爱丽丝", "嗨", "哟"]);
    // world_book 条目已迁移（index/name/key 正确）
    const entry = result.card.data.world_book?.entries[0];
    expect(entry?.index).toBe(7);
    expect(entry?.name).toBe("城市");
    expect(entry?.key).toEqual(["city", "town"]);
    expect(entry?.content).toBe("这里是城市设定内容");
    // data 中无旧字段残留
    expect("character_book" in result.card.data).toBe(false);
    expect("first_mes" in result.card.data).toBe(false);
    expect("alternate_greetings" in result.card.data).toBe(false);
  });

  it("V2 卡多条 entry 均无 id 时应按顺序分配 index（避免拆分时文件名冲突覆盖）", async () => {
    const jsonPath = await writeTempJson("v2-no-id.json", {
      spec: "chara_card_v2",
      spec_version: "2.0",
      data: {
        name: "无id卡",
        description: "条目没有 id 的老卡",
        creator: "tester",
        character_version: "1.0",
        mes_example: "example",
        system_prompt: "system",
        post_history_instructions: "post",
        first_mes: "你好",
        personality: "kind",
        scenario: "city",
        character_book: {
          name: "老世界书",
          entries: [
            { keys: ["城"], content: "城市条目" },
            { keys: [], content: "空key条目" },
          ],
        },
      },
    });

    const result = await loadCardFromFile(jsonPath);

    expect(result.upgradedFromV2).toBe(true);
    const entries = result.card.data.world_book?.entries ?? [];
    expect(entries.length).toBe(2);
    // 两条均无 id：index 必须各不相同（按顺序分配），否则 repo 拆分互相覆盖
    const indexes = entries.map((e) => e.index);
    expect(new Set(indexes).size).toBe(2);
    expect(entries[0].content).toBe("城市条目");
    expect(entries[1].content).toBe("空key条目");
  });

  it("spec=chara_card_v3 但 data 用旧字段名（first_mes + character_book）应走兼容路径归一化", async () => {
    const jsonPath = await writeTempJson("v3-legacy-fields.json", {
      spec: "chara_card_v3",
      spec_version: "3.0",
      data: {
        name: "兼容卡",
        description: "声明 V3 但字段还是旧的",
        creator: "tester",
        character_version: "1.0",
        mes_example: "example",
        system_prompt: "system",
        post_history_instructions: "post",
        first_mes: "兼容问候",
        alternate_greetings: ["备用问候"],
        personality: "calm",
        scenario: "forest",
        character_book: {
          name: "旧世界书",
          entries: [
            {
              id: 5,
              comment: "城镇",
              keys: ["town"],
              content: "城镇设定内容",
            },
          ],
        },
      },
    });

    const result = await loadCardFromFile(jsonPath);

    expect(result.upgradedFromV2).toBe(false);
    expect(result.card.spec).toBe("chara_card_v3");
    // 旧字段名仍被正确合并到 message，而不是被静默丢弃
    expect(result.card.data.message).toEqual(["兼容问候", "备用问候"]);
    // world_book 迁移（index/name/key 正确）
    const entry = result.card.data.world_book?.entries[0];
    expect(entry?.index).toBe(5);
    expect(entry?.name).toBe("城镇");
    expect(entry?.key).toEqual(["town"]);
    // data 中无旧字段残留
    expect("character_book" in result.card.data).toBe(false);
    expect("first_mes" in result.card.data).toBe(false);
  });
});
