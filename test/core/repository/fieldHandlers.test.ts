import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";
import YAML from "yaml";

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

describe("开场白目录", () => {
  const config: FieldConfig = { enabled: true, type: "array", value_type: "string" };

  it.each(["message", "group_only_greetings"])("%s 跳过非 .md 文件并汇总警告", async (field) => {
    const basePath = await createTempDir();
    const dir = path.join(basePath, field);
    await mkdir(dir);
    await writeFile(path.join(dir, "0.md"), "开场白");
    await writeFile(path.join(dir, "0.md.bak"), "旧开场白");
    await writeFile(path.join(dir, "notes.txt"), "笔记");
    await writeFile(path.join(dir, "1.MD"), "备选问候");

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(await loadArrayField(config, basePath, field)).toEqual(["开场白", "备选问候"]);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("0.md.bak"));
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("notes.txt"));
    } finally {
      warn.mockRestore();
    }
  });

  it("message 目录中的非数字 Markdown 文件名仍会报错", async () => {
    const basePath = await createTempDir();
    await mkdir(path.join(basePath, "message"));
    await writeFile(path.join(basePath, "message", "开场白.md"), "内容");
    await expect(loadArrayField(config, basePath, "message")).rejects.toThrow("开场白.md");
  });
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

function jsSplitArrayConfig(overrides: Partial<FieldConfig> = {}): FieldConfig {
  return {
    enabled: true,
    type: "array",
    storage_format: "yaml",
    directory: "scripts",
    file_pattern: "{idx}_{name}.yaml",
    split_content_to_js: true,
    value_type: "dict",
    ...overrides,
  };
}

describe("fieldHandlers split_content_to_js（tavern_helper 脚本 JS+YAML 拆分）", () => {
  it("dump 把 content 拆为同 basename 的 .js 文件，YAML 只留元数据", async () => {
    const basePath = await createTempDir();

    await dumpArrayField(
      [{ type: "script", name: "hello", content: "const a = 1;\nconsole.log(a);" }],
      jsSplitArrayConfig(),
      basePath,
      "scripts",
    );

    expect(existsSync(path.join(basePath, "scripts", "1_hello.yaml"))).toBe(true);
    expect(existsSync(path.join(basePath, "scripts", "1_hello.js"))).toBe(true);

    const yamlObj = YAML.parse(
      await readFile(path.join(basePath, "scripts", "1_hello.yaml"), "utf-8"),
    ) as Record<string, unknown>;
    expect(yamlObj).not.toHaveProperty("content");
    expect(yamlObj.type).toBe("script");
    expect(yamlObj.name).toBe("hello");

    const js = await readFile(path.join(basePath, "scripts", "1_hello.js"), "utf-8");
    expect(js).toBe("const a = 1;\nconsole.log(a);");
  });

  it("dump 递归拆分文件夹内脚本 content 为独立 .js 并在 YAML 写引用", async () => {
    const basePath = await createTempDir();

    const folder = {
      type: "folder",
      name: "工具",
      scripts: [{ type: "script", name: "子", content: "alert(1)" }],
    };
    await dumpArrayField([folder], jsSplitArrayConfig(), basePath, "scripts");

    expect(existsSync(path.join(basePath, "scripts", "1_工具_1_子.js"))).toBe(true);
    expect(
      await readFile(path.join(basePath, "scripts", "1_工具_1_子.js"), "utf-8"),
    ).toBe("alert(1)");

    const folderObj = YAML.parse(
      await readFile(path.join(basePath, "scripts", "1_工具.yaml"), "utf-8"),
    ) as { scripts: Record<string, unknown>[] };
    expect(folderObj.scripts[0].content).toBe("1_工具_1_子.js");
  });

  it("load 从同 basename .js 回填 content", async () => {
    const basePath = await createTempDir();
    const dir = path.join(basePath, "scripts");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "1_hello.yaml"), "type: script\nname: hello\n", "utf-8");
    await writeFile(path.join(dir, "1_hello.js"), "console.log('x')", "utf-8");

    const items = await loadArrayField(jsSplitArrayConfig(), basePath, "scripts");
    expect(items).toHaveLength(1);
    expect((items[0] as Record<string, unknown>).content).toBe("console.log('x')");
  });

  it("load 递归回填文件夹内脚本 content（按 YAML 引用）", async () => {
    const basePath = await createTempDir();
    const dir = path.join(basePath, "scripts");
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, "1_工具.yaml"),
      [
        "type: folder",
        "name: 工具",
        "scripts:",
        "  - type: script",
        "    name: 子",
        "    content: 1_工具_1_子.js",
      ].join("\n"),
      "utf-8",
    );
    await writeFile(path.join(dir, "1_工具_1_子.js"), "alert(2)", "utf-8");

    const items = await loadArrayField(jsSplitArrayConfig(), basePath, "scripts");
    expect(items).toHaveLength(1);
    const folder = items[0] as { scripts: Record<string, unknown>[] };
    expect(folder.scripts[0].content).toBe("alert(2)");
  });

  it("load 兼容旧 .json 脚本（迁移），且内联非 .js content 原样保留", async () => {
    const basePath = await createTempDir();
    const dir = path.join(basePath, "scripts");
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, "9_old.json"),
      JSON.stringify({ type: "script", name: "old", content: "old()" }),
      "utf-8",
    );
    await writeFile(
      path.join(dir, "1_inline.yaml"),
      "type: script\nname: inline\ncontent: inline code\n",
      "utf-8",
    );

    const items = await loadArrayField(jsSplitArrayConfig(), basePath, "scripts");
    expect(items).toHaveLength(2);
    const old = items.find((i) => (i as Record<string, unknown>).name === "old") as Record<
      string,
      unknown
    >;
    expect(old.content).toBe("old()");
    const inline = items.find(
      (i) => (i as Record<string, unknown>).name === "inline",
    ) as Record<string, unknown>;
    expect(inline.content).toBe("inline code");
  });

  it("dump 重写时清除同 basename 的旧 .json（迁移收敛，避免重复加载）", async () => {
    const basePath = await createTempDir();
    const dir = path.join(basePath, "scripts");
    await mkdir(dir, { recursive: true });
    // 模拟旧格式残留：同 basename 的旧 .json（迁移后第一次 repo 重写前的状态）
    await writeFile(
      path.join(dir, "1_old.json"),
      JSON.stringify({ type: "script", name: "old", content: "old()" }),
      "utf-8",
    );

    // 重新 dump（等价于 ecc repo 对迁移仓库的重写）
    await dumpArrayField(
      [{ type: "script", name: "old", content: "old()", _filename: "1_old" }],
      jsSplitArrayConfig(),
      basePath,
      "scripts",
    );

    expect(existsSync(path.join(dir, "1_old.json"))).toBe(false);
    expect(existsSync(path.join(dir, "1_old.yaml"))).toBe(true);
    expect(existsSync(path.join(dir, "1_old.js"))).toBe(true);
  });

  it("load 时同 basename 已有新格式 .yaml 则忽略旧 .json（不产生重复条目）", async () => {
    const basePath = await createTempDir();
    const dir = path.join(basePath, "scripts");
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, "9_old.json"),
      JSON.stringify({ type: "script", name: "old", content: "old()" }),
      "utf-8",
    );
    await writeFile(path.join(dir, "9_old.yaml"), "type: script\nname: old\n", "utf-8");
    await writeFile(path.join(dir, "9_old.js"), "newContent()", "utf-8");

    const items = await loadArrayField(jsSplitArrayConfig(), basePath, "scripts");
    expect(items).toHaveLength(1);
    expect((items[0] as Record<string, unknown>).content).toBe("newContent()");
  });

  it("load 纯旧 .json（无同 basename yaml）仍可迁移加载", async () => {
    const basePath = await createTempDir();
    const dir = path.join(basePath, "scripts");
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, "9_old.json"),
      JSON.stringify({ type: "script", name: "old", content: "old()" }),
      "utf-8",
    );

    const items = await loadArrayField(jsSplitArrayConfig(), basePath, "scripts");
    expect(items).toHaveLength(1);
    expect((items[0] as Record<string, unknown>).content).toBe("old()");
  });

  it("load 迁移去重：zfill 宽度变化（旧 1_s1.json vs 新 001_s1.yaml，身份相同）只保留 yaml 条目", async () => {
    const basePath = await createTempDir();
    const dir = path.join(basePath, "scripts");
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, "1_s1.json"),
      JSON.stringify({ type: "script", name: "s1", id: "sid-1", content: "stale()" }),
      "utf-8",
    );
    await writeFile(path.join(dir, "001_s1.yaml"), "type: script\nname: s1\nid: sid-1\n", "utf-8");
    await writeFile(path.join(dir, "001_s1.js"), "fresh()", "utf-8");

    const items = await loadArrayField(jsSplitArrayConfig(), basePath, "scripts");
    expect(items).toHaveLength(1);
    const s1 = items[0] as Record<string, unknown>;
    expect(s1.name).toBe("s1");
    expect(s1.content).toBe("fresh()");
  });

  it("load 迁移去重：重排场景（旧 2_X.json 陈旧内容 vs 新 4_X.yaml 同身份）只保留新内容", async () => {
    const basePath = await createTempDir();
    const dir = path.join(basePath, "scripts");
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, "2_X.json"),
      JSON.stringify({ type: "script", name: "X", id: "xid-1", content: "STALE()" }),
      "utf-8",
    );
    await writeFile(path.join(dir, "4_X.yaml"), "type: script\nname: X\nid: xid-1\n", "utf-8");
    await writeFile(path.join(dir, "4_X.js"), "FRESH()", "utf-8");

    const items = await loadArrayField(jsSplitArrayConfig(), basePath, "scripts");
    expect(items).toHaveLength(1);
    expect((items[0] as Record<string, unknown>).content).toBe("FRESH()");
  });

  it("load 迁移去重：同名但 id 不同的条目是不同脚本，都应保留", async () => {
    const basePath = await createTempDir();
    const dir = path.join(basePath, "scripts");
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, "2_X.json"),
      JSON.stringify({ type: "script", name: "X", id: "aaa", content: "jsonOne()" }),
      "utf-8",
    );
    await writeFile(path.join(dir, "4_X.yaml"), "type: script\nname: X\nid: bbb\n", "utf-8");

    const items = await loadArrayField(jsSplitArrayConfig(), basePath, "scripts");
    expect(items).toHaveLength(2);
  });

  it("load 大小写：游离 .YAML 与 .json 同 basename 时，.YAML 被加载且 .json 被压制（不丢条目）", async () => {
    const basePath = await createTempDir();
    const dir = path.join(basePath, "scripts");
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, "9_a.json"),
      JSON.stringify({ type: "script", name: "a", content: "json()" }),
      "utf-8",
    );
    await writeFile(path.join(dir, "9_a.YAML"), "type: script\nname: a\ncontent: yamlBlock\n", "utf-8");

    const items = await loadArrayField(jsSplitArrayConfig(), basePath, "scripts");
    expect(items).toHaveLength(1);
    expect((items[0] as Record<string, unknown>).content).toBe("yamlBlock");
  });
});
