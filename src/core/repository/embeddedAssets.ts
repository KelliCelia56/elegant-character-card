import { lstatSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import YAML from "yaml";
import { z } from "zod";

import { IMAGE_EXTENSIONS, matchesImageFormat, type ImageMime } from "../assets/imageFormat.js";
import {
  imageMarker,
  MARKER_PREFIX,
  prefixMime,
  visitStringFields,
  type InlineImage,
} from "../assets/inlineImages.js";
import { parseYamlWithContext } from "./yamlError.js";

const DIRECTORY = "embedded_assets";
const MANIFEST = "manifest.yaml";

const ManifestSchema = z.object({
  version: z.literal(1),
  images: z.array(z.object({
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    mime: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]),
    size: z.number().int().positive(),
    file: z.string(),
    referenceCount: z.number().int().positive(),
    references: z.array(z.object({
      placeholder: z.string(),
      path: z.string().min(1),
      start: z.number().int().nonnegative(),
      end: z.number().int().positive(),
      prefix: z.string(),
      unpadded: z.boolean(),
    })).nonempty(),
  })).nonempty(),
});

function imageFile(sha256: string, mime: ImageMime): string {
  return `images/${sha256}.${IMAGE_EXTENSIONS[mime]}`;
}

/** 独立目录只存清单和去重后的原始字节，不保留 Base64 副本。 */
export async function writeEmbeddedAssets(basePath: string, images: InlineImage[] = []): Promise<void> {
  const dir = path.join(basePath, DIRECTORY);
  if (!images.length && !lstatSync(path.join(dir, MANIFEST), { throwIfNoEntry: false })) return;
  if (lstatSync(dir, { throwIfNoEntry: false })) {
    throw new Error(`已存在内嵌资产目录 ${dir}，请在新目录建仓，以免覆盖已编辑的图片或混用清单。`);
  }

  await mkdir(dir);
  await mkdir(path.join(dir, "images"));
  const entries = [];
  for (const { bytes, sha256, mime, size, references } of images) {
    const file = imageFile(sha256, mime);
    await writeFile(path.join(dir, file), bytes, { flag: "wx" });
    entries.push({
      sha256, mime, size, file, referenceCount: references.length,
      references: references.map((ref, i) => ({
        placeholder: imageMarker(sha256, i + 1),
        ...ref,
      })),
    });
  }
  const text = YAML.stringify({ version: 1, images: entries }, { lineWidth: 0 });
  await writeFile(path.join(dir, MANIFEST), text, { encoding: "utf-8", flag: "wx" });
}

/** 路径只允许已知目录和摘要文件名，逐级拒绝符号链接（含 Windows 目录联接）。 */
function checkPath(target: string, directory: boolean): void {
  const stat = lstatSync(target, { throwIfNoEntry: false });
  if (!stat) throw new Error(`内嵌资产缺失：${target}`);
  if (stat.isSymbolicLink() || !(directory ? stat.isDirectory() : stat.isFile())) {
    throw new Error(`内嵌资产路径非法，禁止符号链接或错误的文件类型：${target}`);
  }
}

async function readReplacements(dir: string): Promise<Map<string, string> | null> {
  const manifest = path.join(dir, MANIFEST);
  if (!lstatSync(dir, { throwIfNoEntry: false })) return null;
  checkPath(dir, true);
  if (!lstatSync(manifest, { throwIfNoEntry: false })) return null;
  checkPath(manifest, false);
  const raw = parseYamlWithContext(await readFile(manifest, "utf-8"), manifest);
  const result = ManifestSchema.safeParse(raw);
  if (!result.success) {
    const key = result.error.issues[0].path.join(".");
    throw new Error(`内嵌资产清单格式错误：${manifest}（${key || "根节点"}）`);
  }
  checkPath(path.join(dir, "images"), true);
  const replacements = new Map<string, string>();
  for (const { file, sha256, mime, referenceCount, references } of result.data.images) {
    if (file !== imageFile(sha256, mime)) {
      throw new Error(`内嵌图片路径越界或与摘要、格式不符：${file}（${manifest}）`);
    }
    if (referenceCount !== references.length) {
      throw new Error(`内嵌图片引用次数不符：${file}（${manifest}）`);
    }
    const target = path.join(dir, file);
    checkPath(target, false);
    const bytes = await readFile(target);
    if (!matchesImageFormat(bytes, mime)) {
      throw new Error(`内嵌图片格式错误，预期 ${mime}：${target}`);
    }
    // 摘要是建仓时的文件标识。替换图片后仍使用原文件名和引用，按当前内容编码。
    const payload = bytes.toString("base64");
    for (const [i, ref] of references.entries()) {
      if (ref.placeholder !== imageMarker(sha256, i + 1) || replacements.has(ref.placeholder) ||
          prefixMime(ref.prefix) !== mime || ref.end <= ref.start) {
        throw new Error(`内嵌图片引用损坏或重复：${ref.path}（${file}，${manifest}）`);
      }
      replacements.set(ref.placeholder, ref.prefix + (ref.unpadded ? payload.replace(/=+$/, "") : payload));
    }
  }
  return replacements;
}

const IMAGE_MARKER = /\[\[ECC_INLINE_IMAGE:[a-f0-9]{64}:[1-9]\d*\]\]/g;

/** 原仓库中每个标记只允许出现一次。导出器可能复制 first_mes 等字段，镜像也需回填。 */
export async function restoreEmbeddedAssets(basePath: string, card: unknown, output: unknown): Promise<void> {
  const dir = path.join(basePath, DIRECTORY);
  const manifest = path.join(dir, MANIFEST);
  const replacements = await readReplacements(dir);
  const seen = new Set<string>();
  visitStringFields(card, (text, field) => {
    if (!text.includes(MARKER_PREFIX)) return;
    if (!replacements) throw new Error(`${field} 含内嵌图片占位标记，但缺少清单：${manifest}`);
    const remaining = text.replace(IMAGE_MARKER, (marker) => {
      if (!replacements.has(marker) || seen.has(marker)) {
        throw new Error(`${field} 的内嵌图片引用未知或重复：${marker}`);
      }
      seen.add(marker);
      return "";
    });
    if (remaining.includes(MARKER_PREFIX)) {
      throw new Error(`${field} 的内嵌图片占位标记损坏`);
    }
  });
  if (!replacements) return;
  for (const marker of replacements.keys()) {
    if (!seen.has(marker)) throw new Error(`内嵌图片引用缺失：${marker}，请检查 ${manifest}`);
  }

  // 不使用建仓时的偏移量或字段路径，脚本可以编辑，条目可以重排。
  visitStringFields(output, (text, field) => {
    if (!text.includes(MARKER_PREFIX)) return;
    const restored = text.replace(IMAGE_MARKER, (marker) => {
      seen.delete(marker);
      return replacements.get(marker) ?? marker;
    });
    if (restored.includes(MARKER_PREFIX)) throw new Error(`${field} 残留内嵌图片占位标记`);
    return restored;
  });
  if (seen.size) {
    throw new Error(`导出格式未保留内嵌图片引用：${seen.values().next().value}，请检查 ${manifest}`);
  }
}
