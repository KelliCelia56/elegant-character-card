import { describe, expect, it } from "vitest";

import { CharacterCardV3Schema } from "../../../src/core/models/cardSchemas.js";
import {
  convertV3ToTavernCard,
  worldBookToSillyTavernNative,
} from "../../../src/core/transforms/tavernExport.js";

function buildCard(extensions: Record<string, unknown>, worldBookName?: string) {
  return CharacterCardV3Schema.parse({
    spec: "chara_card_v3",
    spec_version: "3.0",
    data: {
      name: "测试卡",
      description: "desc",
      creator: "tester",
      character_version: "1.0",
      mes_example: "example",
      system_prompt: "system",
      post_history_instructions: "post",
      personality: "kind",
      scenario: "city",
      message: ["hello"],
      extensions,
      world_book: worldBookName
        ? {
            name: worldBookName,
            entries: [],
          }
        : null,
    },
  });
}

/** clean 世界书条目：other.extensions 含第三方插件未识别字段 cfSortKey */
function buildCleanEntry() {
  return {
    index: 1,
    name: "条目一",
    content: "内容",
    enabled: true,
    activationMode: "always",
    key: [],
    secondaryKey: [],
    selectiveLogic: "andAny",
    role: null,
    caseSensitive: null,
    excludeRecursion: true,
    preventRecursion: true,
    probability: 100,
    position: "beforeChar",
    order: 100,
    depth: 4,
    other: {
      use_regex: false,
      selective: true,
      name: null,
      priority: null,
      extensions: {
        display_index: 1,
        useProbability: true,
        group: "",
        group_override: false,
        group_weight: 100,
        sticky: null,
        cooldown: null,
        delay: null,
        cfSortKey: 7,
      },
    },
  };
}

describe("convertV3ToTavernCard 的 extensions.world 绑定", () => {
  it("world_book.name 存在时应自动写入 extensions.world（与 ST 原生导出行为一致）", () => {
    const card = buildCard({}, "我的世界书");
    const tavern = convertV3ToTavernCard(card) as Record<string, any>;

    expect(tavern.data.extensions.world).toBe("我的世界书");
  });

  it("extensions.world 已显式设置（非空）时不被覆盖", () => {
    const card = buildCard({ world: "显式世界书" }, "我的世界书");
    const tavern = convertV3ToTavernCard(card) as Record<string, any>;

    expect(tavern.data.extensions.world).toBe("显式世界书");
  });

  it("extensions.world 为空字符串时自动填充 world_book.name", () => {
    const card = buildCard({ world: "" }, "我的世界书");
    const tavern = convertV3ToTavernCard(card) as Record<string, any>;

    expect(tavern.data.extensions.world).toBe("我的世界书");
  });

  it("无 world_book 时不写入 world 字段", () => {
    const card = buildCard({});
    const tavern = convertV3ToTavernCard(card) as Record<string, any>;

    expect(tavern.data.extensions.world).toBeUndefined();
  });
});

describe("other.extensions 未识别键反向透传（如第三方插件 cfSortKey）", () => {
  it("convertV3ToTavernCard：character_book 条目 extensions 透传 other.extensions 中的 cfSortKey", () => {
    const card = CharacterCardV3Schema.parse({
      spec: "chara_card_v3",
      spec_version: "3.0",
      data: {
        name: "测试卡",
        description: "desc",
        creator: "tester",
        character_version: "1.0",
        mes_example: "e",
        system_prompt: "s",
        post_history_instructions: "p",
        personality: "kind",
        scenario: "city",
        message: ["hello"],
        world_book: {
          name: "书",
          entries: [buildCleanEntry()],
        },
      },
    });

    const tavern = convertV3ToTavernCard(card) as Record<string, any>;
    const ext = tavern.data.character_book.entries[0].extensions;

    expect(ext.cfSortKey).toBe(7);
    // 已知键仍正常（不被合并逻辑破坏）
    expect(ext.display_index).toBe(1);
    expect(ext.position).toBe(0);
    expect(ext.sticky).toBe(0);
  });

  it("worldBookToSillyTavernNative：扁平 41 字段格式不受透传影响（无 extensions 容器，字段完整）", () => {
    const worldBook = {
      name: "书",
      entries: [buildCleanEntry()],
    };

    const native = worldBookToSillyTavernNative(worldBook) as Record<string, any>;
    const entry = Object.values(native.entries as Record<string, any>)[0];

    // 原生世界书格式无 extensions 容器：核心字段仍正确、不崩溃
    expect(entry.comment).toBe("条目一");
    expect(entry.content).toBe("内容");
    expect(entry.constant).toBe(true);
    expect(entry.uid).toBe(1);
    expect(entry.position).toBe(0);
    expect(entry.depth).toBe(4);
    expect(entry.sticky).toBe(0);
    expect(entry).not.toHaveProperty("extensions");
  });
});
