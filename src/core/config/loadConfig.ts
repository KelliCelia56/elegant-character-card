import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

import YAML from "yaml";

import { DEFAULT_CONFIG } from "../../constants/defaultConfig.js";
import type { AppConfig, FieldConfig } from "./types.js";

function cloneDefaultConfig(): AppConfig {
  return structuredClone(DEFAULT_CONFIG);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * 合并单个字段配置：用户字段浅覆盖默认字段，
 * 双方都定义了嵌套 fields 时逐字段递归合并，避免丢失嵌套默认。
 */
function mergeFieldConfig(
  defaultField: FieldConfig,
  userField: FieldConfig,
): FieldConfig {
  const merged: FieldConfig = { ...defaultField, ...userField };
  if (defaultField.fields && userField.fields) {
    merged.fields = mergeFieldConfigs(defaultField.fields, userField.fields);
  }
  return merged;
}

/**
 * 合并字段表：保留默认的全部字段，用户提供的字段逐个浅合并覆盖；
 * 用户未提供的字段保持默认不变。
 */
function mergeFieldConfigs(
  defaultFields: Record<string, FieldConfig>,
  userFields: Record<string, FieldConfig>,
): Record<string, FieldConfig> {
  const result: Record<string, FieldConfig> = { ...defaultFields };
  for (const [name, userField] of Object.entries(userFields)) {
    const defaultField = defaultFields[name];
    result[name] = defaultField
      ? mergeFieldConfig(defaultField, userField)
      : userField;
  }
  return result;
}

function getUserFieldsConfig(input: unknown): Record<string, FieldConfig> | null {
  if (!isRecord(input)) {
    return null;
  }

  const repositorize = input.repositorize;
  if (!isRecord(repositorize)) {
    return null;
  }

  const fields = repositorize.fields;
  if (!isRecord(fields)) {
    return null;
  }

  return fields as Record<string, FieldConfig>;
}

/**
 * 读取 YAML 配置，并按 Python 版本逻辑做合并（仅覆盖 repositorize.fields）。
 */
export async function loadConfig(configPath = "config.yaml"): Promise<AppConfig> {
  const result = cloneDefaultConfig();

  if (!existsSync(configPath)) {
    return result;
  }

  try {
    const content = await readFile(configPath, "utf-8");
    const parsed = YAML.parse(content) ?? {};

    const userFields = getUserFieldsConfig(parsed);
    if (userFields) {
      result.repositorize.fields = mergeFieldConfigs(
        result.repositorize.fields,
        userFields,
      );
    }

    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`Warning: Failed to load config from ${configPath}: ${message}`);
    return result;
  }
}
