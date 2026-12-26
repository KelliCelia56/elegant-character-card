import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseHTML } from "linkedom";
import { describe, expect, it, vi } from "vitest";

import { VERSION } from "../src/constants/version.js";
import { regexCard, scripts } from "./fixtures/regexScripts.js";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const studioPath = path.resolve(testDir, "../src/ecc-studio.html");

// 在内存 DOM 中执行实际的单文件页面，只替代本机存储、定时器和浏览器下载。
async function openStudio() {
  const { document, Event } = parseHTML(await readFile(studioPath, "utf-8"));
  const downloads: Blob[] = [];
  const url = { createObjectURL(blob: Blob) { downloads.push(blob); return "blob:offline"; } };
  const storage = { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() };
  const start = new Function("window", "document", "localStorage", "URL", "setTimeout", "requestAnimationFrame",
    document.querySelector("script")!.textContent!);
  start({ addEventListener: vi.fn() }, document, storage, url, vi.fn(), vi.fn());

  const get = (selector: string) => document.querySelector(selector)!;
  const click = (action: string) => get(`[data-action="${action}"]`).click();
  function check(selector: string, checked = true) {
    const input = get(selector);
    Object.assign(input, { checked });
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
  async function load(data: unknown, selector = "#regexFileInput") {
    const input = get(selector);
    const file = new File([JSON.stringify(data)], "导入.json");
    Object.assign(input, { files: [file] });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await vi.waitFor(() => expect(get("#toastRegion").textContent).toContain("已导入"));
  }
  return { get, click, check, load, downloads };
}

// 只读取工坊 ZipWriter 生成的无压缩本地文件头，按归档中的实际顺序核对内容。
async function readZip(blob: Blob) {
  expect(blob.type).toBe("application/zip");
  const bytes = Buffer.from(await blob.arrayBuffer());
  const entries = [];
  let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    const size = bytes.readUInt32LE(offset + 18);
    const nameStart = offset + 30;
    const nameEnd = nameStart + bytes.readUInt16LE(offset + 26);
    const start = nameEnd + bytes.readUInt16LE(offset + 28);
    const name = bytes.toString("utf8", nameStart, nameEnd);
    entries.push({ name, data: JSON.parse(bytes.toString("utf8", start, start + size)) });
    offset = start + size;
  }
  expect(bytes.readUInt32LE(offset)).toBe(0x02014b50);
  return entries;
}

describe("ECC 文件工坊独立 HTML", () => {
  it("保持单文件、离线可用且脚本语法有效", async () => {
    const html = await readFile(studioPath, "utf-8");
    const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];

    expect(html).toContain("ECC 文件工坊");
    expect(html).toContain("window.ECCStudioCore");
    expect(html).toContain(`>v${VERSION}</span>`);
    expect(html).toContain("runCoreSelfTests");
    expect(html).toContain('data-view="helper"');
    expect(html).toContain("normalizeTavernHelperExtensions");
    expect(html).toContain("writeTavernHelperRepository");
    expect(html).toContain("extensions/tavern_helper/scripts/");
    expect(html).toContain("TavernHelper_scripts");
    expect(html).not.toMatch(/<script[^>]+\bsrc\s*=/i);
    expect(html).not.toMatch(/<link[^>]+\bhref\s*=\s*["']https?:/i);
    expect(html).not.toMatch(/\bhttps?:\/\//i);
    expect(script).toBeTypeOf("string");
    expect(() => new Function(script!)).not.toThrow();
  });

  it("先勾选第三条再勾选第一条，逐条 ZIP 与合并 JSON 等价，重新导入仍保留原文", async () => {
    const studio = await openStudio();
    await studio.load(scripts);
    expect(studio.get('[data-action="regex-merge"]').hasAttribute("disabled")).toBe(true);
    studio.check('[data-regex-check="2"]');
    studio.check('[data-regex-check="0"]');
    expect(studio.get("#regex-count").textContent).toBe("已选 2 条");
    studio.click("regex-split");
    studio.click("regex-merge");
    const zip = await readZip(studio.downloads[0]);
    const merged = JSON.parse(await studio.downloads[1].text());
    expect(zip.map(({ name }) => name)).toEqual(["1_状态栏_日_夜.json", "3_状态栏_日_夜.json"]);
    expect(zip.map(({ data }) => data)).toEqual(merged);
    expect(merged).toEqual([scripts[0], scripts[2]]);

    const restored = await openStudio();
    await restored.load(merged, "#cardFileInput");
    restored.click("regex-select-all");
    restored.click("regex-merge");
    expect(JSON.parse(await restored.downloads[0].text())).toEqual(merged);
    restored.click("regex-clear");
    expect(restored.get("#regex-count").textContent).toBe("已选 0 条");
    restored.check('[data-regex-check="1"]');
    restored.click("regex-split");
    restored.click("regex-merge");
    restored.click("download-regex-json");
    expect(JSON.parse(await restored.downloads[1].text())).toEqual(scripts[2]);
    expect(JSON.parse(await restored.downloads[2].text())).toEqual([scripts[2]]);
    expect(JSON.parse(await restored.downloads[3].text())).toEqual(scripts[2]);
  });

  it("正则页单独导入对象、保留 HTML 往返和下载 HTML", async () => {
    const studio = await openStudio();
    const script = { ...scripts[0], replaceString: scripts[0].findRegex + "\n```\n\n<p>$1</p>" };
    await studio.load(script);
    studio.click("download-regex-html");
    const html = await studio.downloads[0].text();
    expect(html).toContain("ST-REGEX-META");
    studio.click("regex-select-all");
    studio.click("regex-html-roundtrip");
    Object.assign(studio.get("#regex-html-editor"), { value: html.replace("<p>$1</p>", "<b>$1</b>") });
    const apply = Array.from(studio.get("#modalRoot").querySelectorAll("button"))
      .find((button) => button.textContent === "应用到脚本");
    apply!.click();
    studio.click("regex-merge");
    expect(JSON.parse(await studio.downloads[1].text())).toEqual([
      { ...script, replaceString: script.replaceString.replace("<p>$1</p>", "<b>$1</b>") },
    ]);
  });

  it("空卡禁用正则队列项，导入卡片后队列可同时导出全部正则和整卡", async () => {
    const studio = await openStudio();
    const showExport = () => studio.get('[data-view="export"]').click();
    showExport();
    expect(studio.get('[data-export-format="regex-split"]').hasAttribute("disabled")).toBe(true);
    expect(studio.get('[data-export-format="regex-merge"]').hasAttribute("disabled")).toBe(true);
    const list = scripts.slice(0, 2);
    await studio.load(regexCard(list), "#cardFileInput");
    studio.get('[data-view="regex"]').click();
    studio.check('[data-regex-check="1"]');
    showExport();
    for (const format of ["png", "internal-json", "regex-split", "regex-merge"]) {
      studio.check(`#view-export [data-export-format="${format}"]`, format.startsWith("regex"));
    }
    studio.click("export-selected");
    await vi.waitFor(() => expect(studio.downloads).toHaveLength(1));
    const files = await readZip(studio.downloads[0]);
    expect(files.map(({ name }) => name)).toEqual([
      "Mira.json", "regex_scripts/1_状态栏_日_夜.json", "regex_scripts/2_其他.json", "Mira.regex.json",
    ]);
    expect(files[0].data.data.extensions.regex_scripts).toEqual(list);
    expect(files.slice(1, 3).map(({ data }) => data)).toEqual(list);
    expect(files[3].data).toEqual(list);
  });
});
