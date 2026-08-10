import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { runRepoCommand } from "../../src/cli/commands/repo.js";
import { runValidateCommand } from "../../src/cli/commands/validate.js";
import { runWorldBookRepoCommand } from "../../src/cli/commands/worldBook.js";

const tempDirs: string[] = [];

/** 构造一个包含 assets（产生条目 yaml 文件）的合法 V3 卡 JSON。 */
function createSampleCardJson(): string {
  return JSON.stringify(
    {
      spec: "chara_card_v3",
      spec_version: "3.0",
      data: {
        name: "校验测试角色",
        description: "desc",
        creator: "tester",
        character_version: "1.0",
        mes_example: "example",
        system_prompt: "system",
        post_history_instructions: "post",
        personality: "kind",
        scenario: "city",
        creator_notes: "notes",
        message: ["hello", "a", "b"],
        group_only_greetings: ["g1"],
        assets: [{ name: "城市", type: "background", uri: "city.png", ext: "png" }],
      },
    },
    null,
    2,
  );
}

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "card-validate-"));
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

describe("validate 命令目录支持", () => {
  it("应支持校验角色卡仓库目录并输出摘要（不抛『必须是 PNG 或 JSON』）", async () => {
    const dir = await createTempDir();
    const oldCwd = process.cwd();

    try {
      process.chdir(dir);

      const inputJson = "input.json";
      await writeFile(inputJson, `${createSampleCardJson()}\n`, "utf-8");

      await runRepoCommand(inputJson, {});
      const repoDir = path.join(dir, "校验测试角色");
      expect(existsSync(path.join(repoDir, "_metadata.yaml"))).toBe(true);

      await expect(runValidateCommand(repoDir, {})).resolves.toBeUndefined();
    } finally {
      process.chdir(oldCwd);
    }
  });

  it("主 _metadata.yaml 坏语法时错误信息应含绝对路径与 行:列", async () => {
    const dir = await createTempDir();
    const oldCwd = process.cwd();

    try {
      process.chdir(dir);

      const inputJson = "input.json";
      await writeFile(inputJson, `${createSampleCardJson()}\n`, "utf-8");

      await runRepoCommand(inputJson, {});
      const repoDir = path.join(dir, "校验测试角色");

      // 把主元数据改成坏 YAML（未闭合的 flow 集合）
      await writeFile(path.join(repoDir, "_metadata.yaml"), "data: {\n", "utf-8");

      const metadataPath = path.resolve(repoDir, "_metadata.yaml");
      await expect(runValidateCommand(repoDir, {})).rejects.toThrow(
        new RegExp(`${metadataPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:\\d+:\\d+`),
      );
    } finally {
      process.chdir(oldCwd);
    }
  });

  it("条目 yaml 坏缩进时错误信息应含绝对路径与 行:列", async () => {
    const dir = await createTempDir();
    const oldCwd = process.cwd();

    try {
      process.chdir(dir);

      const inputJson = "input.json";
      await writeFile(inputJson, `${createSampleCardJson()}\n`, "utf-8");

      await runRepoCommand(inputJson, {});
      const repoDir = path.join(dir, "校验测试角色");

      // 找到 assets 下的条目 yaml 并改成坏缩进（行首 tab 非法）
      const assetsDir = path.join(repoDir, "assets");
      const entryPath = path.resolve(assetsDir, "城市_background.yaml");
      expect(existsSync(entryPath)).toBe(true);
      await writeFile(entryPath, "type: \"background\"\n\turi: city.png\n", "utf-8");

      await expect(runValidateCommand(repoDir, {})).rejects.toThrow(
        new RegExp(`${entryPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:\\d+:\\d+`),
      );
    } finally {
      process.chdir(oldCwd);
    }
  });

  it("应支持校验世界书仓库目录", async () => {
    const dir = await createTempDir();
    const oldCwd = process.cwd();

    try {
      process.chdir(dir);

      const wbJson = "world_book.json";
      await writeFile(
        wbJson,
        JSON.stringify({ name: "测试世界书", entries: [], folder_paths: [] }),
        "utf-8",
      );

      await runWorldBookRepoCommand(wbJson, {});
      const repoDir = path.join(dir, "测试世界书");
      expect(existsSync(path.join(repoDir, "entries"))).toBe(true);

      await expect(runValidateCommand(repoDir, {})).resolves.toBeUndefined();
    } finally {
      process.chdir(oldCwd);
    }
  });

  it("JSON 文件路径校验保持可用", async () => {
    const dir = await createTempDir();
    const oldCwd = process.cwd();

    try {
      process.chdir(dir);

      const inputJson = "input.json";
      await writeFile(inputJson, `${createSampleCardJson()}\n`, "utf-8");

      await expect(runValidateCommand(inputJson, {})).resolves.toBeUndefined();
    } finally {
      process.chdir(oldCwd);
    }
  });
});
