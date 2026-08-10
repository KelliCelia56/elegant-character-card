import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { runInfoCommand } from "../../src/cli/commands/info.js";

const tempDirs: string[] = [];

function createWorldBookCardJson(): string {
  return JSON.stringify(
    {
      spec: "chara_card_v3",
      spec_version: "3.0",
      data: {
        name: "条目概览测试角色",
        description: "desc",
        creator: "tester",
        character_version: "1.0",
        mes_example: "example",
        system_prompt: "system",
        post_history_instructions: "post",
        personality: "kind",
        scenario: "city",
        creator_notes: "notes",
        message: ["hello"],
        world_book: {
          name: "测试世界书",
          entries: [
            {
              index: 0,
              name: "第一条",
              content: "内容一",
              enabled: true,
              key: ["k1", "k2"],
              position: "beforeChar",
              depth: 2,
            },
            {
              index: 1,
              name: "第二条",
              content: "内容二",
              enabled: false,
              key: [],
              position: "afterChar",
              depth: 5,
            },
          ],
        },
      },
    },
    null,
    2,
  );
}

function createPlainCardJson(): string {
  return JSON.stringify(
    {
      spec: "chara_card_v3",
      spec_version: "3.0",
      data: {
        name: "无世界书角色",
        description: "desc",
        creator: "tester",
        character_version: "1.0",
        mes_example: "example",
        system_prompt: "system",
        post_history_instructions: "post",
        personality: "kind",
        scenario: "city",
        creator_notes: "notes",
        message: ["hello"],
      },
    },
    null,
    2,
  );
}

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "card-forge-info-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
});

describe("runInfoCommand --entries", () => {
  it("带 world_book 的卡 + --entries 时逐条输出 index/name/enabled/key/position/depth", async () => {
    const dir = await createTempDir();
    const oldCwd = process.cwd();

    try {
      process.chdir(dir);

      const inputJson = "worldbook.json";
      await writeFile(inputJson, `${createWorldBookCardJson()}\n`, "utf-8");

      const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
      let output = "";
      try {
        await runInfoCommand(inputJson, { entries: true });
      } finally {
        output = logSpy.mock.calls
          .map((call) => call.map(String).join(" "))
          .join("\n");
        logSpy.mockRestore();
      }

      expect(output).toContain("第一条");
      expect(output).toContain("#0 [启用] 第一条");
      expect(output).toContain("key=[k1, k2]");
      expect(output).toContain("position=beforeChar");
      expect(output).toContain("depth=2");

      expect(output).toContain("第二条");
      expect(output).toContain("#1 [停用] 第二条");
      expect(output).toContain("key=[空]");
      expect(output).toContain("position=afterChar");
      expect(output).toContain("depth=5");
    } finally {
      process.chdir(oldCwd);
    }
  });

  it("无 --entries 时不输出条目明细（保持原有概览）", async () => {
    const dir = await createTempDir();
    const oldCwd = process.cwd();

    try {
      process.chdir(dir);

      const inputJson = "worldbook.json";
      await writeFile(inputJson, `${createWorldBookCardJson()}\n`, "utf-8");

      const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
      let output = "";
      try {
        await runInfoCommand(inputJson, {});
      } finally {
        output = logSpy.mock.calls
          .map((call) => call.map(String).join(" "))
          .join("\n");
        logSpy.mockRestore();
      }

      expect(output).toContain("📚 World Book:");
      expect(output).not.toContain("#0 [启用]");
      expect(output).not.toContain("position=beforeChar");
    } finally {
      process.chdir(oldCwd);
    }
  });

  it("无 world_book 的卡 + --entries 不崩溃、无条目明细", async () => {
    const dir = await createTempDir();
    const oldCwd = process.cwd();

    try {
      process.chdir(dir);

      const inputJson = "plain.json";
      await writeFile(inputJson, `${createPlainCardJson()}\n`, "utf-8");

      const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
      let output = "";
      try {
        await runInfoCommand(inputJson, { entries: true });
      } finally {
        output = logSpy.mock.calls
          .map((call) => call.map(String).join(" "))
          .join("\n");
        logSpy.mockRestore();
      }

      expect(output).toContain("🎭 角色: 无世界书角色");
      expect(output).not.toContain("📚 World Book:");
      expect(output).not.toContain("#0 [");
    } finally {
      process.chdir(oldCwd);
    }
  });
});
