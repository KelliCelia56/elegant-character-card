import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { scanInlineImages, splitInlineImages } from "../../../src/core/assets/inlineImages.js";
import { gif, jpeg, png, uri, webp } from "../../fixtures/inlineImages.js";

describe("递归扫描内嵌图片", () => {
  it("按字节去重，记录各处原始路径、起止位置、摘要和两种大小", () => {
    const first = uri("png", png);
    const input = {
      data: {
        message: [`🚲<img src="${first}"> `, `![图](${uri("gif", gif)})`],
        extensions: {
          regex_scripts: [{ replaceString: `url(${uri("webp", webp)})` }],
          "a.b": [uri("jpeg", jpeg), uri("jpg", jpeg)],
          html: `<img src='${first}'><img src="${first}">`,
        },
        world_book: { entries: [{ content: first }] },
      },
    };
    const original = structuredClone(input);
    const scan = scanInlineImages(input);
    expect(input).toEqual(original);
    expect(scan.warnings).toEqual([]);
    expect(scan.count).toBe(8);
    expect(scan.images.map((item) => item.mime)).toEqual([
      "image/png", "image/gif", "image/webp", "image/jpeg",
    ]);
    expect(scan.uniqueBytes).toBe(png.length + gif.length + webp.length + jpeg.length);
    expect(scan.decodedBytes).toBe(scan.uniqueBytes + png.length * 3 + jpeg.length);
    const image = scan.images[0];
    expect(image.size).toBe(png.length);
    expect(image.sha256).toBe(createHash("sha256").update(png).digest("hex"));
    expect(image.references.map((ref) => ref.path)).toEqual([
      "data.message[0]", "data.extensions.html", "data.extensions.html", "data.world_book.entries[0].content",
    ]);
    const { start, end } = image.references[0];
    expect(input.data.message[0].slice(start, end)).toBe(first);
    expect(scan.images[3].references[1].path).toBe('data.extensions["a.b"][1]');
  });

  it("拆分使用确定性标记，同一图片的每个引用可单独核对", () => {
    const input = { text: [uri("gif", gif), uri("gif", gif)] };
    const second = structuredClone(input);
    splitInlineImages(input);
    splitInlineImages(second);
    expect(input).toEqual(second);
    expect(input.text[0]).not.toBe(input.text[1]);
    expect(() => splitInlineImages(input)).toThrow(/已包含.*占位标记/);
  });

  it.each([
    '"data:image/png;base64," + part',
    '"data:" + "image/png;base64," + part',
    'data:image/webp;base64,$' + '{chunk}',
    '"data:image/jpeg;base64,/9j/" + rest',
    '"data:image\\/png;base64,xxx"',
    'data:image/png;base64,iVBOR\\nxyz',
    'data:image/gif;base64,not-an-image',
    uri("webp", gif),
    uri("png", png.subarray(0, -1)),
    uri("gif", gif) + "==",
    uri("webp", webp).replace("data:", "data\\u003a"),
    `"${uri("gif", gif)}" + suffix`,
    `\\"${uri("gif", gif)}\\"`,
  ])("保留动态、转义或不可靠的引用并标明字段位置（%#）", (text) => {
    const input = { content: text };
    const scan = splitInlineImages(input);
    expect(input.content).toBe(text);
    expect(scan.images).toHaveLength(0);
    expect(scan.warnings).toHaveLength(1);
    expect(scan.warnings[0]).toMatch(/content @\d+.*保留原文/);
  });

  it("远程资源和其他类型不会触发拆分", () => {
    const input = { link: "https://example.invalid/image.jpg", value: "data:text/plain;base64,SGk=" };
    expect(splitInlineImages(input)).toMatchObject({ images: [], count: 0, warnings: [] });
  });
});
