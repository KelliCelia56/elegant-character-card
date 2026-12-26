import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rename, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { Command } from "commander";
import encodeChunks from "png-chunks-encode";
import extractChunks from "png-chunks-extract";
import * as textChunk from "png-chunk-text";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import YAML from "yaml";

import { runBuildCommand } from "../../src/cli/commands/build.js";
import { runInfoCommand } from "../../src/cli/commands/info.js";
import { registerRepoCommand, runRepoCommand } from "../../src/cli/commands/repo.js";
import { runValidateCommand } from "../../src/cli/commands/validate.js";
import { embedCardMetadata, readCardMetadata } from "../../src/core/png/metadata.js";
import { gif, png, uri, webp } from "../fixtures/inlineImages.js";

const repo = "测试图片";
const dir = path.join(repo, "embedded_assets");
const manifest = path.join(dir, "manifest.yaml");
const script = path.join(repo, "extensions", "tavern_helper", "scripts", "1_脚本.js");
const gifUri = uri("gif", gif);
const webpUri = uri("webp", webp);
const pngUri = uri("png", png);
const altGif = gifUri.replace("data:image/gif;base64,", "DATA:IMAGE/GIF;BASE64,").replace(/=+$/, "");
const content = `throw Error("禁止执行");\r\nconst imgs = ["${webpUri}", "${altGif}"];\r\n`;
const card = {
  spec: "chara_card_v3",
  spec_version: "3.0",
  first_mes: gifUri,
  data: {
    name: repo, creator: "", character_version: "1", personality: "", scenario: "",
    description: `body { background: url(${pngUri}) }`,
    system_prompt: "", post_history_instructions: "", mes_example: "",
    first_mes: gifUri, alternate_greetings: [],
    assets: [{ name: "封面", type: "icon", ext: "png", uri: pngUri }],
    character_book: { entries: [{ id: 3, comment: "图", keys: ["图"], content: webpUri }] },
    extensions: {
      tavern_helper: { scripts: [{ name: "脚本", content }] },
      regex_scripts: [{ scriptName: "正则", replaceString: `<img src="${gifUri}">` }],
      extra: { urls: ["https://example.invalid/image.png", '"data:image/png;base64," + value'] },
    },
  },
};

const originalCwd = process.cwd();
let temp: string;
beforeEach(async () => {
  temp = await mkdtemp(path.join(tmpdir(), "ecc-images-"));
  process.chdir(temp);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await writeFile("card.json", JSON.stringify(card), "utf-8");
});

afterEach(async () => {
  vi.restoreAllMocks();
  process.chdir(originalCwd);
  await rm(temp, { recursive: true, force: true });
});

async function split(input = "card.json") {
  const program = new Command();
  registerRepoCommand(program);
  await program.parseAsync(["repo", input, "--split-inline-images"], { from: "user" });
  return YAML.parse(await readFile(manifest, "utf-8"));
}

function checkOutput(text: string) {
  expect(text).not.toMatch(/ECC_INLINE_IMAGE|embedded_assets|manifest\.yaml|image_path/);
  const output = JSON.parse(text);
  expect(output.contributors).toEqual(["elegant-character-card"]);
  expect(output.data.assets).toEqual(card.data.assets);
  expect(output.data.description).toBe(card.data.description);
  expect(output.first_mes).toBe(gifUri);
  expect(output.data.first_mes).toBe(gifUri);
  expect(output.data.character_book.entries[0].content).toBe(webpUri);
  const ext = output.data.extensions;
  expect(ext.regex_scripts[0].replaceString).toBe(card.data.extensions.regex_scripts[0].replaceString);
  expect(ext.extra).toEqual(card.data.extensions.extra);
  expect(Buffer.from(ext.tavern_helper.scripts[0].content)).toEqual(Buffer.from(content));
}

describe("内嵌图片建仓和回填", () => {
  it("不传参数的仓库仍存原文，无清单也可以构建", async () => {
    await runRepoCommand("card.json", {});
    expect(existsSync(dir)).toBe(false);
    expect(await readFile(script, "utf-8")).toBe(content);
    await runBuildCommand(repo, { output: "plain" });
    checkOutput(await readFile("plain.json", "utf-8"));
  });

  it("V2 升级保留标准资产、多语言备注和群聊开场白中的图片", async () => {
    const legacy = {
      spec: "chara_card_v2",
      spec_version: "2.0",
      data: { ...card.data, creator_notes_multilingual: { en: gifUri }, group_only_greetings: [pngUri] },
    };
    await writeFile("legacy.json", JSON.stringify(legacy), "utf-8");
    await split("legacy.json");
    await runBuildCommand(repo, { output: "upgrade" });
    const text = await readFile("upgrade.json", "utf-8");
    checkOutput(text);
    expect(JSON.parse(text).data.creator_notes_multilingual).toEqual({ en: gifUri });
    expect(JSON.parse(text).data.group_only_greetings).toEqual([pngUri]);
  });

  it("阻止在同一仓库覆盖已拆分图片或带入过期清单", async () => {
    await split();
    const original = await readFile(script, "utf-8");
    await expect(runRepoCommand("card.json", {})).rejects.toThrow(/已存在内嵌资产目录/);
    await expect(split()).rejects.toThrow(/已存在内嵌资产目录/);
    expect(await readFile(script, "utf-8")).toBe(original);
  });

  it("PNG 建仓去重并保留原路径，JSON、内部格式、单块和双块 PNG 均可离线回读", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("不应联网"));
    await writeFile("base.png", png);
    await embedCardMetadata(JSON.stringify(card), "base.png", "input.png", true);
    const { images } = await split("input.png");
    expect(images).toHaveLength(3);
    expect(await readdir(path.join(dir, "images"))).toHaveLength(3);
    const refs = images.flatMap((image: { references: unknown[] }) => image.references);
    expect(refs).toHaveLength(7);
    for (const image of images) expect(image.referenceCount).toBe(image.references.length);
    expect(refs.map((ref: { path: string }) => ref.path)).toEqual(expect.arrayContaining([
      "data.first_mes", "data.character_book.entries[0].content", "data.extensions.regex_scripts[0].replaceString",
    ]));
    expect(await readFile(manifest, "utf-8")).not.toContain(gif.toString("base64"));
    expect(await readFile(script, "utf-8")).not.toContain("base64");
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/extra\.urls\[1\].*保留原文/));
    expect(await readFile(path.join(repo, "character.png"))).toEqual(png);
    await runBuildCommand(repo, { output: "out" });
    checkOutput(await readFile("out.json", "utf-8"));
    await runBuildCommand(repo, { output: "internal", internal: true });
    const internal = JSON.parse(await readFile("internal.json", "utf-8"));
    expect(internal.data.message[0]).toBe(gifUri);
    expect(internal.data.extensions.tavern_helper.scripts[0].content).toBe(content);
    for (const legacy of [false, true]) {
      await runBuildCommand(repo, { format: "png", output: "out", legacy });
      const { stats, metadata } = await readCardMetadata("out.png");
      expect(stats.chunks.map((c) => c.keyword)).toEqual(legacy ? ["ccv3", "chara"] : ["ccv3"]);
      expect(stats.consistent).toBe(legacy ? true : null);
      checkOutput(metadata!);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("允许移动标记并修改脚本，替换文件后所有共享引用更新，其他图片不变", async () => {
    const { images } = await split();
    const image = images.find((item: { mime: string }) => item.mime === "image/gif");
    const modified = Buffer.from(gif);
    modified[13] = 0xff;
    await writeFile(path.join(dir, image.file), modified);
    await writeFile(script, "// 前面新增一行\n" + await readFile(script, "utf-8"), "utf-8");
    await runBuildCommand(repo, { output: "edit" });
    const { data } = JSON.parse(await readFile("edit.json", "utf-8"));
    expect(data.first_mes).toBe(uri("gif", modified));
    expect(data.extensions.regex_scripts[0].replaceString).toContain(uri("gif", modified));
    expect(data.extensions.tavern_helper.scripts[0].content).toBe(
      "// 前面新增一行\n" + content.replace(gif.toString("base64").slice(0, -1), modified.toString("base64").slice(0, -1)),
    );
    expect(data.assets[0].uri).toBe(pngUri);
    expect(data.character_book.entries[0].content).toBe(webpUri);
  });

  it("图片缺失或实际格式不符时给出具体文件，不写出结果", async () => {
    const { images } = await split();
    const file = path.join(dir, images[0].file);
    await unlink(file);
    await expect(runBuildCommand(repo, { output: "broken" })).rejects.toThrow(file);
    await expect(runValidateCommand(repo)).rejects.toThrow(file);
    await writeFile(file, gif);
    await expect(runBuildCommand(repo, { output: "broken" })).rejects.toThrow(/格式错误.*\.png/);
    expect(existsSync("broken.json")).toBe(false);
  });

  it("拒绝越界、错误 MIME、损坏的清单及丢失的清单", async () => {
    const data = await split();
    const file = data.images[0].file;
    data.images[0].file = "../character.png";
    await writeFile(manifest, YAML.stringify(data), "utf-8");
    await expect(runBuildCommand(repo, {})).rejects.toThrow(/路径越界/);
    data.images[0].file = file;
    data.images[0].references[0].prefix = "data:image/gif;base64,";
    await writeFile(manifest, YAML.stringify(data), "utf-8");
    await expect(runBuildCommand(repo, {})).rejects.toThrow(/引用损坏/);
    await writeFile(manifest, "version: 2\n", "utf-8");
    await expect(runBuildCommand(repo, {})).rejects.toThrow(/清单格式错误/);
    await unlink(manifest);
    await expect(runBuildCommand(repo, {})).rejects.toThrow(/manifest.yaml/);
    await rename(dir, "moved");
    await expect(runBuildCommand(repo, {})).rejects.toThrow(/缺少清单/);
  });

  it("阻止图片目录通过符号链接指向仓库外", async () => {
    await split();
    const folder = path.join(dir, "images");
    await rename(folder, "outside");
    await symlink(path.resolve("outside"), folder, process.platform === "win32" ? "junction" : "dir");
    await expect(runBuildCommand(repo, {})).rejects.toThrow(/符号链接/);
  });

  it("占位标记缺失、重复、未知或残缺均拒绝生成 PNG", async () => {
    await split();
    const original = await readFile(script, "utf-8");
    const marker = original.match(/\[\[ECC_INLINE_IMAGE:.*?\]\]/)![0];
    for (const damaged of ["", marker + marker, marker.replace(/:\d+\]\]$/, ":99]]"), marker.slice(0, -1)]) {
      expect(damaged).not.toBe(marker);
      await writeFile(script, original.replace(marker, damaged), "utf-8");
      await expect(runBuildCommand(repo, { format: "png", output: "broken" })).rejects.toThrow(/引用|标记/);
    }
    expect(existsSync("broken.png")).toBe(false);
  });

  it("引用被移入酒馆格式会过滤的字段时拒绝静默丢图", async () => {
    await split();
    const original = await readFile(script, "utf-8");
    const marker = original.match(/\[\[ECC_INLINE_IMAGE:.*?\]\]/)![0];
    await writeFile(script, original.replace(marker, ""), "utf-8");
    const metaPath = path.join(repo, "_metadata.yaml");
    const meta = YAML.parse(await readFile(metaPath, "utf-8"));
    meta.data.nickname = marker;
    await writeFile(metaPath, YAML.stringify(meta), "utf-8");
    await expect(runBuildCommand(repo, { output: "lost" })).rejects.toThrow(/导出格式未保留/);
    expect(existsSync("lost.json")).toBe(false);
  });
});

describe("资产统计与 PNG 元数据块", () => {
  it("info、validate 和仓库校验按引用和内容分别计数，不重复统计镜像", async () => {
    await split();
    for (const print of [() => runInfoCommand("card.json"), () => runValidateCommand("card.json"), () => runValidateCommand(repo)]) {
      vi.mocked(console.log).mockClear();
      await print();
      const output = vi.mocked(console.log).mock.calls.flat().join("\n");
      expect(output).toContain("data.assets): 1");
      expect(output).toContain("7 处引用，去重后 3 张");
      expect(output).toContain("image/gif: 3");
      expect(output).toContain("image/png: 2");
      expect(output).toContain("image/webp: 2");
      expect(output).toContain(`${gif.length * 3 + webp.length * 2 + png.length * 2} 字节`);
      expect(output).toContain(`去重后 ${gif.length + webp.length + png.length} 字节`);
    }
  });

  it("两块不一致时均提示，按解码字节比较且始终优先取 ccv3", async () => {
    const chunks = extractChunks(png);
    const text = JSON.stringify(card);
    const primary = Buffer.from(text).toString("base64");
    chunks.splice(-1, 0,
      textChunk.encode("chara", Buffer.from("{}").toString("base64")),
      textChunk.encode("ccv3", primary),
    );
    await writeFile("mismatch.png", encodeChunks(chunks));
    for (const print of [runInfoCommand, runValidateCommand]) {
      vi.clearAllMocks();
      await print("mismatch.png");
      const output = vi.mocked(console.log).mock.calls.flat().join("\n");
      expect(output).toContain(repo);
      expect(output).toContain("chara: 10 字节");
      expect(output).toContain(`ccv3: ${primary.length + 5} 字节`);
      expect(output).toContain(`解码后 ${Buffer.byteLength(text)} 字节`);
      expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/chara 与 ccv3 内容不一致.*优先读取 ccv3/));
    }
  });
});
