import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import type { FieldConfig } from "../../../src/core/config/types.js";
import {
  dumpArrayField,
  loadArrayField,
} from "../../../src/core/repository/fieldHandlers.js";

const tempDirs: string[] = [];

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "card-forge-fh-"));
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

function jsonArrayConfig(overrides: Partial<FieldConfig> = {}): FieldConfig {
  return {
    enabled: true,
    type: "array",
    storage_format: "json",
    directory: "TavernHelperScripts",
    file_pattern: "{idx}_{name}.json",
    value_type: "dict",
    ...overrides,
  };
}

describe("fieldHandlers JSON 存储格式（storage_format: json）", () => {
  it("dump 写入 config.directory 下的 .json 文件且内容为 JSON 而非 YAML", async () => {
    const basePath = await createTempDir();

    await dumpArrayField(
      [{ id: 1, name: "xxx", content: "hello" }],
      jsonArrayConfig(),
      basePath,
      "extensions",
    );

    const filePath = path.join(basePath, "TavernHelperScripts", "1_xxx.json");
    expect(existsSync(filePath)).toBe(true);

    const content = await readFile(filePath, "utf-8");
    expect(content).not.toContain("id: 1");
    expect(JSON.parse(content)).toEqual({ id: 1, name: "xxx", content: "hello" });
  });

  it("load 读回 .json 并按文件名数字排序、注入去扩展名的 _filename", async () => {
    const basePath = await createTempDir();
    const config = jsonArrayConfig();

    // 12 条：字典序排序会把 10/11/12 排到 2 前面，numeric 排序则按 1..12
    const items = Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      name: `item${index + 1}`,
      content: `content-${index + 1}`,
    }));

    await dumpArrayField(items, config, basePath, "extensions");

    const loaded = await loadArrayField(config, basePath, "extensions");
    expect(loaded.map((item) => (item as Record<string, unknown>).id)).toEqual(
      Array.from({ length: 12 }, (_, index) => index + 1),
    );
    expect(loaded.map((item) => (item as Record<string, unknown>)._filename)).toEqual(
      Array.from({ length: 12 }, (_, index) => {
        const padded = String(index + 1).padStart(3, "0");
        return `${padded}_item${index + 1}`;
      }),
    );
  });

  it("未配置 directory 时回退到 fieldName 目录", async () => {
    const basePath = await createTempDir();
    const config = jsonArrayConfig({ directory: undefined });

    await dumpArrayField([{ id: 1, name: "xxx", content: "hello" }], config, basePath, "scripts");
    expect(existsSync(path.join(basePath, "scripts", "1_xxx.json"))).toBe(true);

    const items = await loadArrayField(config, basePath, "scripts");
    expect(items).toHaveLength(1);
    expect((items[0] as Record<string, unknown>)._filename).toBe("1_xxx");
  });

  it("dict 值类型：dump 追加 .json 扩展名，load 过滤 yaml/.yml", async () => {
    const basePath = await createTempDir();
    const config = jsonArrayConfig({ file_pattern: "{idx}_{name}" });

    // memoized _filename 路径：dump 应追加 .json 而非 .yaml
    await dumpArrayField(
      [{ id: 1, name: "aaa", content: "hello", _filename: "3_old" }],
      config,
      basePath,
      "extensions",
    );
    expect(existsSync(path.join(basePath, "TavernHelperScripts", "3_old.json"))).toBe(true);

    // 混入一个 yaml 文件，load 时必须被过滤
    await writeFile(
      path.join(basePath, "TavernHelperScripts", "2_yyy.yaml"),
      "id: 2\n",
      "utf-8",
    );

    const items = await loadArrayField(config, basePath, "extensions");
    expect(items).toHaveLength(1);
    expect((items[0] as Record<string, unknown>).id).toBe(1);
  });

  it("坏 JSON 文件 load 时抛错且消息含文件路径", async () => {
    const basePath = await createTempDir();
    const config = jsonArrayConfig();

    const dir = path.join(basePath, "TavernHelperScripts");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "broken.json"), "{ not valid json !!!", "utf-8");

    await expect(loadArrayField(config, basePath, "extensions")).rejects.toThrow("broken.json");
    await expect(loadArrayField(config, basePath, "extensions")).rejects.toThrow("不是有效 JSON");
  });
});
