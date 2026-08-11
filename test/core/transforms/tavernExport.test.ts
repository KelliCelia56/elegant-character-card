import { describe, expect, it } from "vitest";

import { CharacterCardV3Schema } from "../../../src/core/models/cardSchemas.js";
import { convertV3ToTavernCard } from "../../../src/core/transforms/tavernExport.js";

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
