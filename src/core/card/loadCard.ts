import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { scanInlineImages, splitInlineImages, type InlineImageScan } from "../assets/inlineImages.js";
import type { CharacterCardV3 } from "../models/cardSchemas.js";
import { readCardMetadata, type CardMetadataStats } from "../png/metadata.js";
import { parseV3OrUpgradeFromV2 } from "../transforms/cardTransforms.js";

export interface LoadedCardResult {
  card: CharacterCardV3;
  upgradedFromV2: boolean;
  source: "png" | "json";
  png?: CardMetadataStats;
  inlineImages?: InlineImageScan;
}

interface LoadOptions {
  inlineImages?: "scan" | "split";
}

function parseCard(text: string, context: string, options: LoadOptions) {
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${context} 不是有效 JSON：${message}`);
  }
  // 先记录输入卡的原字段路径（如 first_mes、character_book），再做 V2/V3 字段迁移。
  // 酒馆顶层的同名镜像由导出器生成，只处理 data 中的权威内容。
  let inlineImages: InlineImageScan | undefined;
  if (options.inlineImages && payload && typeof payload === "object" && "data" in payload) {
    const root = { data: payload.data };
    inlineImages = options.inlineImages === "split" ? splitInlineImages(root) : scanInlineImages(root);
  }
  return { ...parseV3OrUpgradeFromV2(payload), inlineImages };
}

export async function loadCardFromPng(imagePath: string, options: LoadOptions = {}): Promise<LoadedCardResult> {
  if (!existsSync(imagePath)) {
    throw new Error(`输入文件不存在: ${imagePath}`);
  }

  const { metadata, stats } = await readCardMetadata(imagePath);
  if (!metadata) {
    throw new Error(`PNG 中未找到角色卡元数据: ${imagePath}`);
  }

  return {
    ...parseCard(metadata, imagePath, options),
    source: "png",
    png: stats,
  };
}

export async function loadCardFromJson(jsonPath: string, options: LoadOptions = {}): Promise<LoadedCardResult> {
  if (!existsSync(jsonPath)) {
    throw new Error(`输入文件不存在: ${jsonPath}`);
  }

  const text = await readFile(jsonPath, "utf-8");
  return {
    ...parseCard(text, jsonPath, options),
    source: "json",
  };
}

export async function loadCardFromFile(filePath: string, options: LoadOptions = {}): Promise<LoadedCardResult> {
  const ext = path.extname(filePath).toLowerCase();

  if (ext === ".png") {
    return loadCardFromPng(filePath, options);
  }

  if (ext === ".json") {
    return loadCardFromJson(filePath, options);
  }

  throw new Error("输入必须是 PNG 或 JSON 文件");
}
