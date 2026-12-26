import { createHash } from "node:crypto";

import { matchesImageFormat, type ImageMime } from "./imageFormat.js";

export interface ImageReference {
  path: string;
  /** 建仓时在原字符串中的 UTF-16 区间，仅供定位。 */
  start: number;
  end: number;
  prefix: string;
  unpadded: boolean;
}

export interface InlineImage {
  sha256: string;
  mime: ImageMime;
  size: number;
  bytes: Buffer;
  references: ImageReference[];
}

export interface InlineImageScan {
  images: InlineImage[];
  warnings: string[];
  count: number;
  decodedBytes: number;
  uniqueBytes: number;
}

export const MARKER_PREFIX = "[[ECC_INLINE_IMAGE:";

export function imageMarker(sha256: string, occurrence: number): string {
  return `${MARKER_PREFIX}${sha256}:${occurrence}]]`;
}

/** 分配前检查保留标记，防止把原文误当作本次生成的引用。 */
export function splitInlineImages(root: unknown): InlineImageScan {
  visitStringFields(root, (text, path) => {
    if (text.includes(MARKER_PREFIX)) {
      throw new Error(`${path} 已包含内嵌图片占位标记，无法安全拆分，请检查输入卡。`);
    }
  });
  return scanInlineImages(root, imageMarker);
}

/** 遍历 JSON 字符串值。路径仅作说明，绝不将卡内字段名当作表达式或文件名。 */
export function visitStringFields(
  value: unknown,
  visit: (text: string, path: string) => string | void,
  path = "",
): void {
  if (typeof value === "string") {
    visit(value, path);
    return;
  }
  if (!value || typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  for (const [key, child] of Object.entries(record)) {
    const field = Array.isArray(value) ? `${path}[${key}]`
      : /^[\w$]+$/.test(key) ? (path ? `${path}.${key}` : key)
      : `${path}[${JSON.stringify(key)}]`;
    if (typeof child === "string") {
      const next = visit(child, field);
      if (next !== undefined && next !== child) record[key] = next;
    } else {
      visitStringFields(child, visit, field);
    }
  }
}

const HEADER = /^data:(image\/(?:png|jpe?g|webp|gif));base64,$/i;

export function prefixMime(prefix: string): ImageMime | undefined {
  const mime = HEADER.exec(prefix)?.[1].toLowerCase();
  return mime === "image/jpg" ? "image/jpeg" : mime as ImageMime | undefined;
}

function hasStaticBoundary(text: string, start: number, end: number): boolean {
  // 不尝试合并 JS 字符串、求值模板或还原二次转义的 JSON。
  if (/\\["'`]?$/.test(text.slice(Math.max(0, start - 2), start))) return false;
  if (end === text.length) return true;
  if (!/[\s"'`),;\]}<>，。；）]/.test(text[end])) return false;
  if (/["'`]/.test(text[end])) {
    let i = end + 1;
    while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] === "+") return false;
  }
  return true;
}

/** 只认完整且可按原样编码的静态 Data URI。建仓时可在同一次遍历中替换引用。 */
export function scanInlineImages(
  root: unknown,
  replace?: (sha256: string, occurrence: number) => string,
): InlineImageScan {
  const images = new Map<string, InlineImage>();
  const warnings: string[] = [];
  let count = 0;
  let decodedBytes = 0;
  let uniqueBytes = 0;

  visitStringFields(root, (text, path) => {
    const candidates = /data(?:\\?:|\\x3a|\\u003a)(?:["'`]\s*\+\s*["'`])?image(?:\\*\/|\\x2f|\\u002f|["'`]\s*\+)/gi;
    const literal = /(data:image\/(?:png|jpe?g|webp|gif);base64,)([a-z0-9+/=]+)/iy;
    let match;
    let cursor = 0;
    const parts: string[] = [];
    while ((match = candidates.exec(text))) {
      const start = match.index;
      literal.lastIndex = start;
      const uri = literal.exec(text);
      const end = literal.lastIndex;
      if (!uri || !hasStaticBoundary(text, start, end)) {
        warnings.push(`${path} @${start}：可能含动态拼接、转义或不支持的图片格式，保留原文`);
        continue;
      }
      candidates.lastIndex = end;
      const [, prefix, payload] = uri;
      const mime = prefixMime(prefix)!;
      const bytes = Buffer.from(payload, "base64");
      // Buffer.from 本身会容忍非法字符、错误填充和截断，必须再做一次规范编码比对。
      const canonical = bytes.toString("base64");
      const unpadded = canonical !== payload;
      if ((unpadded && canonical.replace(/=+$/, "") !== payload) || !matchesImageFormat(bytes, mime)) {
        warnings.push(`${path} @${start}：Base64 或 ${mime} 图片格式错误，保留原文`);
        continue;
      }
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      let image = images.get(sha256);
      if (!image) {
        image = { sha256, mime, size: bytes.length, bytes, references: [] };
        images.set(sha256, image);
        uniqueBytes += bytes.length;
      }
      image.references.push({ path, start, end, prefix, unpadded });
      count++;
      decodedBytes += bytes.length;
      if (replace) {
        parts.push(text.slice(cursor, start), replace(sha256, image.references.length));
        cursor = end;
      }
    }
    if (cursor) return parts.join("") + text.slice(cursor);
  });
  return { images: [...images.values()], warnings, count, decodedBytes, uniqueBytes };
}
