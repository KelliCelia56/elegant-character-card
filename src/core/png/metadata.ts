import { readFile, writeFile } from "node:fs/promises";

import extractChunks, { type PngChunk } from "png-chunks-extract";
import encodeChunks from "png-chunks-encode";
import * as textChunk from "png-chunk-text";

export interface PngTextChunk {
  keyword: string;
  text: string;
}

export interface CardMetadataStats {
  chunks: { keyword: string; size: number; encodedSize: number; decodedSize: number }[];
  consistent: boolean | null;
}

const CARD_METADATA_PRIMARY_KEY = "ccv3";
const CARD_METADATA_LEGACY_KEY = "chara";

function encodeMetadataToBase64(metadata: string): string {
  return Buffer.from(metadata, "utf-8").toString("base64");
}

/** 大卡可能有两个数 MB 的 tEXt 块。直接切分 Latin-1 字节，避免逐字符拼接整段 Base64。 */
function decodeText(data: Uint8Array): PngTextChunk {
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const separator = bytes.indexOf(0);
  if (separator < 0 || bytes.includes(0, separator + 1)) return textChunk.decode(data);
  return {
    keyword: bytes.toString("latin1", 0, separator),
    text: bytes.toString("latin1", separator + 1),
  };
}

function withoutCardMetadataChunks(chunks: PngChunk[]): PngChunk[] {
  return chunks.filter((chunk) => {
    if (chunk.name !== "tEXt") {
      return true;
    }

    try {
      const { keyword } = decodeText(chunk.data);
      return keyword !== CARD_METADATA_PRIMARY_KEY && keyword !== CARD_METADATA_LEGACY_KEY;
    } catch {
      return true;
    }
  });
}

function insertBeforeIend(chunks: PngChunk[], extraChunks: PngChunk[]): PngChunk[] {
  const cloned = [...chunks];
  const iendIndex = cloned.findIndex((chunk) => chunk.name === "IEND");

  if (iendIndex < 0) {
    throw new Error("无效 PNG：缺少 IEND chunk");
  }

  cloned.splice(iendIndex, 0, ...extraChunks);
  return cloned;
}

/**
 * 读取 PNG 中所有 tEXt chunk。
 */
export async function readPngTextChunks(imagePath: string): Promise<PngTextChunk[]> {
  const pngBuffer = await readFile(imagePath);
  const chunks = extractChunks(new Uint8Array(pngBuffer));

  return chunks
    .filter((chunk) => chunk.name === "tEXt")
    .map((chunk) => decodeText(chunk.data));
}

/**
 * 将角色卡 JSON 文本写入 PNG 的 ccv3/chara 文本块。
 */
export async function embedCardMetadata(
  metadata: string,
  imagePath: string,
  outputPath: string,
  legacy = false,
): Promise<void> {
  const pngBuffer = await readFile(imagePath);
  const chunks = extractChunks(new Uint8Array(pngBuffer));

  const cleanedChunks = withoutCardMetadataChunks(chunks);
  const encodedMetadata = encodeMetadataToBase64(metadata);

  const newTextChunks: PngChunk[] = [
    textChunk.encode(CARD_METADATA_PRIMARY_KEY, encodedMetadata),
  ];

  if (legacy) {
    newTextChunks.push(textChunk.encode(CARD_METADATA_LEGACY_KEY, encodedMetadata));
  }

  const mergedChunks = insertBeforeIend(cleanedChunks, newTextChunks);
  const nextPngBuffer = Buffer.from(encodeChunks(mergedChunks));

  await writeFile(outputPath, nextPngBuffer);
}

/**
 * 一次读出角色卡与块统计。比较解码后的原始字节，不对 JSON 做格式化或归一化。
 */
export async function readCardMetadata(imagePath: string): Promise<{
  metadata: string | null;
  stats: CardMetadataStats;
}> {
  const textChunks = await readPngTextChunks(imagePath);
  const chunks: CardMetadataStats["chunks"] = [];
  let primary: Buffer | undefined;
  let legacy: Buffer | undefined;
  for (const { keyword, text } of textChunks) {
    if (keyword !== CARD_METADATA_PRIMARY_KEY && keyword !== CARD_METADATA_LEGACY_KEY) continue;
    const decoded = Buffer.from(text, "base64");
    chunks.push({
      keyword,
      size: keyword.length + 1 + text.length,
      encodedSize: text.length,
      decodedSize: decoded.length,
    });
    if (keyword === CARD_METADATA_PRIMARY_KEY) primary ??= decoded;
    else legacy ??= decoded;
  }
  const consistent = primary && legacy ? primary.equals(legacy) : null;
  if (consistent === false) {
    console.warn("⚠️ PNG 中 chara 与 ccv3 内容不一致，已优先读取 ccv3。");
  }
  return {
    metadata: (primary ?? legacy)?.toString("utf-8") ?? null,
    stats: { chunks, consistent },
  };
}

export async function extractCardMetadata(imagePath: string): Promise<string | null> {
  return (await readCardMetadata(imagePath)).metadata;
}

/**
 * 复制 PNG，同时剥离所有角色卡 metadata chunk（ccv3/chara），输出一张"裸图"。
 */
export async function stripCardMetadataFromPng(
  inputPath: string,
  outputPath: string,
): Promise<void> {
  const pngBuffer = await readFile(inputPath);
  const chunks = extractChunks(new Uint8Array(pngBuffer));
  const cleanedChunks = withoutCardMetadataChunks(chunks);
  const nextPngBuffer = Buffer.from(encodeChunks(cleanedChunks));
  await writeFile(outputPath, nextPngBuffer);
}
