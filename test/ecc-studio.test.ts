import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { VERSION } from "../src/constants/version.js";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const studioPath = path.resolve(testDir, "../src/ecc-studio.html");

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
});
