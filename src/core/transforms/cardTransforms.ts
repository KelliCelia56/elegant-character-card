import { z } from "zod";

import { normalizeLegacyBookInPayload } from "../book/bookFormat.js";
import {
  CharacterCardV2Schema,
  CharacterCardV3Schema,
  type CharacterCardV2,
  type CharacterCardV3,
} from "../models/cardSchemas.js";

/**
 * 先按 V3（新格式）解析角色卡。
 */
export function parseCharacterCardV3(input: unknown): CharacterCardV3 {
  return CharacterCardV3Schema.parse(input);
}

/**
 * 将 V2 角色卡升级为 V3（book 条目同步迁移为新格式）。
 */
export function upgradeV2ToV3(cardV2: CharacterCardV2): CharacterCardV3 {
  const payload = {
    data: cardV2.data,
  };

  const normalized = normalizeLegacyBookInPayload(payload) as { data: unknown };

  return CharacterCardV3Schema.parse({
    data: normalized.data,
  });
}

type AnyRecord = Record<string, unknown>;

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === "object" && value !== null;
}

/**
 * data 是否仍带旧字段名（first_mes / alternate_greetings / character_book）。
 * 若带旧字段名，即使 spec=chara_card_v3，直接按 V3 解析也会"成功"但静默丢弃数据
 * （zod 默认剥离未知键、message 又有默认值），必须先走归一化兼容路径。
 */
function hasLegacyDataFields(input: unknown): boolean {
  if (!isRecord(input)) {
    return false;
  }
  const data = input.data;
  if (!isRecord(data)) {
    return false;
  }
  return (
    "first_mes" in data || "alternate_greetings" in data || "character_book" in data
  );
}

/**
 * 先按 V3（新格式）解析原始 payload；失败后按 V2 解析并升级为 V3；
 * 均失败时再尝试"spec=v3 但 data 用旧字段名"的兼容路径（归一化后按 V3 解析）。
 * 归一化只发生在 V2 升级与兼容路径内部，纯 V3 输入不做任何改写。
 */
export function parseV3OrUpgradeFromV2(input: unknown): {
  card: CharacterCardV3;
  upgradedFromV2: boolean;
} {
  // (1) 先按 V3 解析原始 payload
  let cardV3: CharacterCardV3 | null = null;
  let v3Issues: z.ZodIssue[] = [];
  try {
    cardV3 = CharacterCardV3Schema.parse(input);
  } catch (error) {
    v3Issues = error instanceof z.ZodError ? error.issues : [];
  }

  // V3 解析成功且 data 无旧字段名残留 → 直接返回
  if (cardV3 && !hasLegacyDataFields(input)) {
    return {
      card: cardV3,
      upgradedFromV2: false,
    };
  }

  try {
    // (2) 按 V2 解析原始 payload，成功则升级为 V3
    const cardV2 = CharacterCardV2Schema.parse(input);
    return {
      card: upgradeV2ToV3(cardV2),
      upgradedFromV2: true,
    };
  } catch (v2Error) {
    try {
      // (3) 兼容路径：spec=v3 但 data 用旧字段名 → 归一化后再按 V3 解析
      return {
        card: CharacterCardV3Schema.parse(normalizeLegacyBookInPayload(input)),
        upgradedFromV2: false,
      };
    } catch (compatError) {
      // (4) 全部失败：合并所有 ZodError issues 抛错
      const issues = [
        ...v3Issues,
        ...(v2Error instanceof z.ZodError ? v2Error.issues : []),
        ...(compatError instanceof z.ZodError ? compatError.issues : []),
      ];

      throw new z.ZodError(issues);
    }
  }
}
