import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { runLintCommand } from "../../src/cli/commands/lint.js";
import { runRepoCommand } from "../../src/cli/commands/repo.js";

const tempDirs: string[] = [];

/** 含 5 类问题的 V3 内部格式 JSON：index 重复、key 为空、name 重复、enabled 但内容为空、regex_scripts 名称重复 */
function createProblemCardJson(): string {
  return JSON.stringify(
    {
      spec: "chara_card_v3",
      spec_version: "3.0",
      data: {
        name: "Lint 问题角色",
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
          entries: [
            { index: 1, name: "城市", content: "城市描述", enabled: true, key: ["city"] },
            // index 与上一条重复 → error
            { index: 1, name: "城市别名", content: "重复索引", enabled: true, key: ["town"] },
            // key 为空数组（省略走默认 []）→ warning
            { index: 2, name: "空关键词", content: "无关键词", enabled: true },
            // name 与第一条重复 → warning
            { index: 3, name: "城市", content: "重复名称", enabled: true, key: ["capital"] },
            // enabled 但 content 为空 → warning
            { index: 4, name: "空内容", content: "", enabled: true, key: ["blank"] },
          ],
        },
        extensions: {
          regex_scripts: [
            { id: 1, scriptName: "清洗脚本", findRegex: "a" },
            { id: 2, scriptName: "清洗脚本", findRegex: "b" },
          ],
        },
      },
    },
    null,
    2,
  );
}

/** 干净卡：index 唯一且连续、key 非空、name 唯一、content 非空、regex_scripts 名称唯一 */
function createCleanCardJson(): string {
  return JSON.stringify(
    {
      spec: "chara_card_v3",
      spec_version: "3.0",
      data: {
        name: "Lint 干净角色",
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
          entries: [
            { index: 1, name: "城市", content: "城市描述", enabled: true, key: ["city"] },
            { index: 2, name: "人物", content: "人物描述", enabled: true, key: ["person"] },
          ],
        },
        extensions: {
          regex_scripts: [{ id: 1, scriptName: "清洗脚本", findRegex: "a" }],
        },
      },
    },
    null,
    2,
  );
}

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "card-forge-lint-"));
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

describe("lint 命令一致性检查", () => {
  it("含问题的 JSON：抛出错误且消息覆盖全部问题描述", async () => {
    const dir = await createTempDir();
    const oldCwd = process.cwd();

    try {
      process.chdir(dir);

      const problemJson = "problem.json";
      await writeFile(problemJson, `${createProblemCardJson()}\n`, "utf-8");

      let thrown: unknown = null;
      try {
        await runLintCommand(problemJson, {});
      } catch (error) {
        thrown = error;
      }

      expect(thrown).not.toBeNull();
      const message = thrown instanceof Error ? thrown.message : String(thrown);
      expect(message).toContain("index 重复");
      expect(message).toContain("regex_scripts");
      expect(message).toContain("key 为空");
      expect(message).toContain("名称重复");
      expect(message).toContain("内容为空");
    } finally {
      process.chdir(oldCwd);
    }
  });

  it("干净仓库目录：不抛错", async () => {
    const dir = await createTempDir();
    const oldCwd = process.cwd();

    try {
      process.chdir(dir);

      const cleanJson = "clean.json";
      await writeFile(cleanJson, `${createCleanCardJson()}\n`, "utf-8");

      await runRepoCommand(cleanJson, {});
      const repoDir = "Lint 干净角色";

      await expect(runLintCommand(repoDir, {})).resolves.toBeUndefined();
    } finally {
      process.chdir(oldCwd);
    }
  });

  it("输入不存在的文件：报「输入文件不存在」", async () => {
    const dir = await createTempDir();
    const oldCwd = process.cwd();

    try {
      process.chdir(dir);

      await expect(runLintCommand("missing.json", {})).rejects.toThrow(
        /输入文件不存在/,
      );
    } finally {
      process.chdir(oldCwd);
    }
  });
});
