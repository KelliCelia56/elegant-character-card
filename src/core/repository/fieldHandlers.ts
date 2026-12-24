import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import YAML from "yaml";

import type { FieldConfig, FieldType } from "../config/types.js";
import { parseYamlWithContext } from "./yamlError.js";

type DataObject = Record<string, unknown>;

type StorageFormat = "yaml" | "json";

function resolveStorageFormat(config: FieldConfig): StorageFormat {
  return config.storage_format ?? "yaml";
}

/** 字段存储目录：优先用 config.directory，缺省回退到 fieldName */
function fieldStorageDir(config: FieldConfig, fieldName: string): string {
  return config.directory ?? fieldName;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function ensureDir(filePath: string): Promise<void> {
  const dirname = path.dirname(filePath);
  if (!dirname || dirname === ".") {
    return;
  }

  await mkdir(dirname, { recursive: true });
}

export function sanitizeFilename(name: string): string {
  if (!name) {
    return "unnamed";
  }

  const illegalChars = /[\/\\?%*:|"<>.]/g;
  const sanitized = name.replace(illegalChars, "_").replace(/^[ _.]+|[ _.]+$/g, "");

  return sanitized || "unnamed";
}

/**
 * 移除原版角色卡里不存在的冗余字段：
 *  - null / undefined：V3 schema 给可选字段填的默认值（如 nickname/source/...）
 *  - 空对象 {}：未使用的容器（如 extensions:{}）
 * 保留：空字符串 ""、空数组 []（这些在原版酒馆卡里通常是真实存在的）
 */
export function stripDefaultEmptyFields(
  data: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === null || value === undefined) continue;
    if (
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.keys(value as Record<string, unknown>).length === 0
    ) {
      continue;
    }
    result[key] = value;
  }
  return result;
}

function normalizePathChain(rawPath: unknown): string {
  if (typeof rawPath !== "string") {
    return "";
  }

  const segments = rawPath
    .split(/[\\/]/)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)
    .map((segment) => sanitizeFilename(segment));

  return segments.join("/");
}

function expandPathWithParents(pathChain: string): string[] {
  const normalized = normalizePathChain(pathChain);
  if (!normalized) {
    return [];
  }

  const segments = normalized.split("/");
  const result: string[] = [];
  for (let i = 1; i <= segments.length; i += 1) {
    result.push(segments.slice(0, i).join("/"));
  }

  return result;
}

function dedupeAndSortPathChains(paths: string[]): string[] {
  const unique = new Set<string>();
  for (const pathChain of paths) {
    for (const expanded of expandPathWithParents(pathChain)) {
      unique.add(expanded);
    }
  }

  return Array.from(unique).sort((a, b) =>
    a.localeCompare(b, "zh-CN", {
      numeric: true,
      sensitivity: "base",
    }),
  );
}

function isWorldBookEntriesContext(
  fieldName: string,
  valueType: string,
  config: FieldConfig,
): boolean {
  return (
    valueType === "dict" && fieldName === "entries" && config.split_content_to_md === true
  );
}

async function listRelativeFilesRecursively(rootPath: string): Promise<string[]> {
  const files: string[] = [];

  async function walk(currentPath: string): Promise<void> {
    const entries = await readdir(currentPath, { withFileTypes: true });
    for (const entry of entries) {
      const absolutePath = path.join(currentPath, entry.name);
      if (entry.isDirectory()) {
        await walk(absolutePath);
        continue;
      }

      if (entry.isFile()) {
        const relativePath = path.relative(rootPath, absolutePath).replaceAll("\\", "/");
        files.push(relativePath);
      }
    }
  }

  await walk(rootPath);
  return files;
}

async function listRelativeDirectoriesRecursively(rootPath: string): Promise<string[]> {
  const directories: string[] = [];

  async function walk(currentPath: string): Promise<void> {
    const entries = await readdir(currentPath, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }

      const absolutePath = path.join(currentPath, entry.name);
      const relativePath = path.relative(rootPath, absolutePath).replaceAll("\\", "/");
      const normalized = normalizePathChain(relativePath);
      if (normalized) {
        directories.push(normalized);
      }
      await walk(absolutePath);
    }
  }

  await walk(rootPath);
  return directories;
}

function toPosixRelativePath(rootPath: string, targetPath: string): string {
  const relative = path.relative(rootPath, targetPath).replaceAll("\\", "/");
  return relative === "." ? "" : normalizePathChain(relative);
}

async function yamlSafeDump(data: unknown, filePath: string): Promise<void> {
  await ensureDir(filePath);
  const yamlText = YAML.stringify(data, {
    indent: 2,
    lineWidth: 0,
    sortMapEntries: false,
  });
  await writeFile(filePath, yamlText, "utf-8");
}

async function safeFileWrite(content: string, filePath: string): Promise<void> {
  await ensureDir(filePath);
  await writeFile(filePath, content, "utf-8");
}

function formatWithDotNotation(pattern: string, data: Record<string, unknown>): string {
  return pattern.replace(/\{([^}]+)\}/g, (_, placeholder: string) => {
    if (placeholder.includes(".")) {
      const keys = placeholder.split(".");
      let value: unknown = data;

      for (const key of keys) {
        if (!isRecord(value) || !(key in value)) {
          throw new Error(`Could not find '${placeholder}' in data`);
        }
        value = value[key];
      }

      return sanitizeFilename(String(value));
    }

    if (!(placeholder in data)) {
      throw new Error(`Could not find '${placeholder}' in data`);
    }

    return sanitizeFilename(String(data[placeholder]));
  });
}

function extractFilenameFromPattern(
  pattern: string,
  item: Record<string, unknown>,
): string | null {
  try {
    return formatWithDotNotation(pattern, item);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(
      `Warning: Could not extract filename from pattern '${pattern}' with item ${JSON.stringify(item)}. Error: ${message}`,
    );
    return null;
  }
}

async function writeValue(
  value: unknown,
  filePath: string,
  valueType = "string",
  storageFormat: StorageFormat = "yaml",
): Promise<void> {
  if (valueType === "string") {
    await safeFileWrite(String(value ?? ""), filePath);
    return;
  }

  if (storageFormat === "json") {
    await ensureDir(filePath);
    await writeFile(filePath, JSON.stringify(value, null, 2), "utf-8");
    return;
  }

  await yamlSafeDump(value, filePath);
}

async function readValue(
  filePath: string,
  valueType = "string",
  storageFormat: StorageFormat = "yaml",
): Promise<unknown> {
  if (!existsSync(filePath)) {
    return valueType === "string" ? "" : {};
  }

  const content = await readFile(filePath, "utf-8");
  if (valueType === "string") {
    return content;
  }

  if (storageFormat === "json") {
    try {
      return JSON.parse(content) ?? {};
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`文件: ${filePath} 不是有效 JSON: ${message}`);
    }
  }

  // 走带文件上下文的解析：坏 YAML 时报错信息直接带 文件:行:列
  const loaded = parseYamlWithContext(content, filePath);
  return loaded ?? {};
}

export async function dumpStringField(
  content: unknown,
  basePath: string,
  filename: string,
): Promise<void> {
  if (!content) {
    return;
  }

  const filePath = path.join(basePath, filename);
  await writeValue(content, filePath, "string");
}

/**
 * 拆分 dict 条目的 content 字段为独立文件（.md 或 .js），YAML 只保留元数据。
 * - split_content_to_md：world_book 条目 → {basename}.md
 * - split_content_to_js：tavern_helper 脚本 → {basename}.js；
 *   文件夹元素（含 scripts 数组）递归拆分：嵌套脚本 content 写为
 *   {父前缀}_{idx}_{name}.js，脚本对象中的 content 替换为该文件名引用
 *   （build 时据此回填，保证往返无损）。
 */
async function maybeSplitContentToFile(
  item: unknown,
  config: FieldConfig,
  valueType: string,
  fullPath: string,
  yamlFilename: string,
): Promise<unknown> {
  const jsMode = config.split_content_to_js === true;
  if ((!config.split_content_to_md && !jsMode) || valueType !== "dict" || !isRecord(item)) {
    return item;
  }

  let rest: Record<string, unknown> = item;
  if (typeof item.content === "string") {
    const ext = jsMode ? ".js" : ".md";
    const contentFilename = `${path.parse(yamlFilename).name}${ext}`;
    await writeValue(item.content, path.join(fullPath, contentFilename), "string");

    const { content: _content, ...withoutContent } = item;
    rest = withoutContent;
  }

  if (jsMode && Array.isArray(rest.scripts)) {
    return {
      ...rest,
      scripts: await splitNestedScriptContents(
        rest.scripts,
        fullPath,
        path.parse(yamlFilename).name,
      ),
    };
  }
  return rest;
}

/**
 * 递归拆分文件夹内嵌套脚本的 content：写为 {prefix}_{idx}_{name}.js 文件，
 * 脚本对象中的 content 替换为该文件名引用。支持任意深度嵌套文件夹。
 */
async function splitNestedScriptContents(
  scripts: unknown[],
  fullPath: string,
  prefix: string,
): Promise<unknown[]> {
  const result: unknown[] = [];
  for (let idx = 0; idx < scripts.length; idx += 1) {
    const script = scripts[idx];
    if (!isRecord(script)) {
      result.push(script);
      continue;
    }
    const childName = sanitizeFilename(String(script.name ?? "script"));
    const childPrefix = `${prefix}_${idx + 1}_${childName}`;
    if (Array.isArray(script.scripts)) {
      result.push({
        ...script,
        scripts: await splitNestedScriptContents(script.scripts, fullPath, childPrefix),
      });
      continue;
    }
    if (typeof script.content !== "string") {
      result.push(script);
      continue;
    }
    const jsFilename = `${childPrefix}.js`;
    await writeValue(script.content, path.join(fullPath, jsFilename), "string");
    result.push({ ...script, content: jsFilename });
  }
  return result;
}

/**
 * 反向回填：把 .md/.js 内容文件读回 item.content。
 * - 显式引用（content 为以 .md/.js 结尾的文件名）优先；
 * - 否则回退到同 basename 内容文件；
 * - 内联非引用内容（不以对应扩展名结尾的字符串）原样保留；
 * - split_content_to_js 时递归处理文件夹内嵌套脚本（按 YAML 中 content 引用回填）。
 */
async function maybeHydrateContentFile(
  item: unknown,
  config: FieldConfig,
  valueType: string,
  fullPath: string,
  yamlFilename: string,
): Promise<unknown> {
  const jsMode = config.split_content_to_js === true;
  if ((!config.split_content_to_md && !jsMode) || valueType !== "dict" || !isRecord(item)) {
    return item;
  }

  const ext = jsMode ? ".js" : ".md";
  if (typeof item.content === "string" && !item.content.toLowerCase().endsWith(ext)) {
    // 内联内容（非文件引用）：不拆分；js 模式仍需递归处理文件夹
    return jsMode && Array.isArray(item.scripts)
      ? { ...item, scripts: await hydrateNestedScriptContents(item.scripts, fullPath) }
      : item;
  }

  const candidates = [
    typeof item.content === "string" ? item.content : null,
    `${path.parse(yamlFilename).name}${ext}`,
  ].filter((name): name is string => !!name);

  let hydrated: Record<string, unknown> = item;
  const contentName = candidates.find((name) => existsSync(path.join(fullPath, name)));
  if (contentName) {
    const contentPath = path.join(fullPath, contentName);
    const content = await readValue(contentPath, "string");
    hydrated = { ...hydrated, content: String(content ?? "") };
  }

  if (jsMode && Array.isArray(hydrated.scripts)) {
    return {
      ...hydrated,
      scripts: await hydrateNestedScriptContents(hydrated.scripts, fullPath),
    };
  }
  return hydrated;
}

/**
 * 递归回填文件夹内嵌套脚本 content：按 YAML 中的 .js 引用读取文件内容；
 * 内联（非 .js 引用）或引用文件缺失时原样保留。
 */
async function hydrateNestedScriptContents(
  scripts: unknown[],
  fullPath: string,
): Promise<unknown[]> {
  const result: unknown[] = [];
  for (const script of scripts) {
    if (!isRecord(script)) {
      result.push(script);
      continue;
    }
    if (Array.isArray(script.scripts)) {
      result.push({
        ...script,
        scripts: await hydrateNestedScriptContents(script.scripts, fullPath),
      });
      continue;
    }
    if (typeof script.content !== "string" || !script.content.toLowerCase().endsWith(".js")) {
      result.push(script);
      continue;
    }
    const contentPath = path.join(fullPath, script.content);
    if (existsSync(contentPath)) {
      const content = await readValue(contentPath, "string");
      result.push({ ...script, content: String(content ?? "") });
    } else {
      result.push(script);
    }
  }
  return result;
}

export async function dumpArrayField(
  items: unknown,
  config: FieldConfig,
  basePath: string,
  fieldName: string,
): Promise<void> {
  if (!Array.isArray(items) || items.length === 0) {
    return;
  }

  const fullPath = path.join(basePath, fieldStorageDir(config, fieldName));
  const valueType = config.value_type ?? "string";
  const storageFormat = resolveStorageFormat(config);
  const isWorldBookEntries = isWorldBookEntriesContext(fieldName, valueType, config);
  const zfillLength = Math.min(items.length, 3);

  if (config.file_pattern) {
    for (let idx = 0; idx < items.length; idx += 1) {
      const sourceItem = items[idx];
      const item = isRecord(sourceItem) ? { ...sourceItem } : sourceItem;
      const expectedExt =
        valueType === "dict" ? (storageFormat === "json" ? ".json" : ".yaml") : ".md";
      let filename: string;

      // 文件名记忆：若 item 带有 _filename（来自上一轮 load 或 JSON 通道穿透），
      // 优先按它落盘，避免 user 改 name 后 file_pattern 把文件名改飞了。
      const memoizedFilename =
        isRecord(item) && typeof item._filename === "string" ? item._filename.trim() : "";
      if (memoizedFilename) {
        const sanitized = sanitizeFilename(memoizedFilename);
        filename = sanitized.toLowerCase().endsWith(expectedExt)
          ? sanitized
          : `${sanitized}${expectedExt}`;
      } else {
        filename = config.file_pattern;

        if (filename.includes("{idx}")) {
          const indexText =
            fieldName === "message"
              ? String(idx)
              : String(idx + 1).padStart(zfillLength, "0");
          filename = filename.replaceAll("{idx}", indexText);
        }

        if (isRecord(item)) {
          filename =
            extractFilenameFromPattern(filename, item) ??
            (valueType === "dict" ? `${idx + 1}${expectedExt}` : `${idx + 1}.md`);
        }
      }

      // _filename 信息已编码进文件名本身，剥离避免 yaml 中"两份"
      if (isRecord(item) && "_filename" in item) {
        delete item._filename;
      }

      const pathChain = isWorldBookEntries && isRecord(item) ? normalizePathChain(item.path_chain) : "";
      if (isWorldBookEntries && isRecord(item)) {
        delete item.path_chain;
      }

      const targetDir = pathChain ? path.join(fullPath, ...pathChain.split("/")) : fullPath;

      const outputValue = await maybeSplitContentToFile(item, config, valueType, targetDir, filename);
      const filePath = path.join(targetDir, filename);
      await writeValue(outputValue, filePath, valueType, storageFormat);

      // jsMode + yaml 存储：清除同 basename 的旧 .json（旧 JSON 拆分格式残留），
      // 避免迁移期同一脚本 .json/.yaml 并存导致 load 重复（迁移收敛）
      if (
        valueType === "dict" &&
        storageFormat === "yaml" &&
        config.split_content_to_js === true &&
        /\.ya?ml$/i.test(filename)
      ) {
        const legacyJson = path.join(targetDir, `${path.parse(filename).name}.json`);
        if (existsSync(legacyJson)) {
          await unlink(legacyJson);
        }
      }
    }

    return;
  }

  for (let idx = 0; idx < items.length; idx += 1) {
    const fallbackExt =
      valueType === "dict" ? (storageFormat === "json" ? "json" : "yaml") : "md";
    const sourceItem = items[idx];
    const item = isRecord(sourceItem) ? { ...sourceItem } : sourceItem;
    const indexText = fieldName === "message" ? String(idx) : String(idx + 1);
    const pathChain = isWorldBookEntries && isRecord(item) ? normalizePathChain(item.path_chain) : "";
    if (isWorldBookEntries && isRecord(item)) {
      delete item.path_chain;
    }
    if (isRecord(item) && "_filename" in item) {
      delete item._filename;
    }

    const targetDir = pathChain ? path.join(fullPath, ...pathChain.split("/")) : fullPath;
    const filePath = path.join(targetDir, `${indexText}.${fallbackExt}`);
    await writeValue(item, filePath, valueType, storageFormat);
  }
}

export async function dumpDictField(
  data: unknown,
  config: FieldConfig,
  basePath: string,
  fieldName: string,
): Promise<void> {
  if (!isRecord(data) || Object.keys(data).length === 0) {
    return;
  }

  const fullPath = path.join(basePath, fieldName);
  const valueType = config.value_type ?? "string";

  if (config.file_pattern) {
    for (const [key, value] of Object.entries(data)) {
      const filename = config.file_pattern.replaceAll("{key}", key);
      const filePath = path.join(fullPath, filename);
      await writeValue(value, filePath, valueType);
    }
    return;
  }

  await yamlSafeDump(data, path.join(fullPath, "_metadata.yaml"));
}

export async function dumpNestedField(
  data: unknown,
  config: FieldConfig,
  basePath: string,
  fieldName: string,
): Promise<void> {
  if (!isRecord(data) || Object.keys(data).length === 0) {
    return;
  }

  const fullPath = path.join(basePath, fieldName);
  const fieldsConfig = config.fields ?? {};
  const modifiedData: DataObject = { ...data };

  const worldBookFolderPaths =
    fieldName === "world_book"
      ? dedupeAndSortPathChains([
          ...(Array.isArray(modifiedData.folder_paths)
            ? modifiedData.folder_paths.map((item) => String(item))
            : []),
          ...(Array.isArray(modifiedData.entries)
            ? modifiedData.entries
                .filter((entry): entry is Record<string, unknown> => isRecord(entry))
                .map((entry) => String(entry.path_chain ?? ""))
            : []),
        ])
      : [];

  for (const [subFieldName, subFieldConfig] of Object.entries(fieldsConfig)) {
    if (!subFieldConfig.enabled || !(subFieldName in modifiedData)) {
      continue;
    }

    const subFieldData = modifiedData[subFieldName];
    if (!subFieldData) {
      delete modifiedData[subFieldName];
      continue;
    }

    const subFieldType = subFieldConfig.type;
    if (subFieldType === "array") {
      await dumpArrayField(subFieldData, subFieldConfig, fullPath, subFieldName);
      modifiedData[subFieldName] = path.join(fullPath, subFieldName);
    } else if (subFieldType === "dict") {
      await dumpDictField(subFieldData, subFieldConfig, fullPath, subFieldName);
      modifiedData[subFieldName] = path.join(fullPath, subFieldName);
    } else if (subFieldType === "nested") {
      // 二级 nested：递归拆分子字段（如 extensions.tavern_helper = { scripts, variables }）
      await dumpNestedField(subFieldData, subFieldConfig, fullPath, subFieldName);
      modifiedData[subFieldName] = path.join(fullPath, subFieldName);
    } else if (subFieldType === "string") {
      const filename = subFieldConfig.filename ?? `${subFieldName}.md`;
      await dumpStringField(subFieldData, fullPath, filename);
      modifiedData[subFieldName] = path.join(fullPath, filename);
    }
  }

  if (fieldName === "world_book") {
    const entriesPath = path.join(fullPath, "entries");
    await mkdir(entriesPath, { recursive: true });

    for (const folderPath of worldBookFolderPaths) {
      await mkdir(path.join(entriesPath, ...folderPath.split("/")), { recursive: true });
    }

    delete modifiedData.folder_paths;
  }

  // 写入前剔除原版酒馆卡里不存在的冗余字段（null / 空对象）
  const cleanedData = stripDefaultEmptyFields(modifiedData);
  if (Object.keys(cleanedData).length > 0) {
    await yamlSafeDump(cleanedData, path.join(fullPath, "_metadata.yaml"));
  }
}

export async function handleField(
  fieldData: unknown,
  fieldType: FieldType,
  config: FieldConfig,
  basePath: string,
  fieldName: string,
  data: DataObject,
): Promise<void> {
  if (!fieldData) {
    data[fieldName] = fieldData;
    return;
  }

  if (fieldType === "string") {
    const filename = config.filename ?? `${fieldName}.md`;
    await dumpStringField(fieldData, basePath, filename);
    data[fieldName] = path.join(basePath, filename);
  } else if (fieldType === "array") {
    await dumpArrayField(fieldData, config, basePath, fieldName);
    data[fieldName] = path.join(basePath, fieldName);
  } else if (fieldType === "dict") {
    await dumpDictField(fieldData, config, basePath, fieldName);
    data[fieldName] = path.join(basePath, fieldName);
  } else if (fieldType === "nested") {
    await dumpNestedField(fieldData, config, basePath, fieldName);
    data[fieldName] = path.join(basePath, fieldName);
  } else {
    data[fieldName] = fieldData;
  }
}

export async function loadStringField(
  basePath: string,
  filename: string,
): Promise<string | null> {
  const filePath = path.join(basePath, filename);
  const content = await readValue(filePath, "string");
  return String(content || "") || null;
}

export async function loadArrayField(
  config: FieldConfig,
  basePath: string,
  fieldName: string,
): Promise<unknown[]> {
  // 使用 numeric 排序，避免 1.yaml / 10.yaml / 11.yaml / 2.yaml
  // 这类文件名按纯字典序被排成 1,10,11,2...，从而打乱数组顺序。
  const compareArrayFilenames = (a: string, b: string): number =>
    a.localeCompare(b, "zh-CN", { numeric: true, sensitivity: "base" });

  const fullPath = path.join(basePath, fieldStorageDir(config, fieldName));
  if (!existsSync(fullPath)) {
    return [];
  }

  const valueType = config.value_type ?? "string";
  const storageFormat = resolveStorageFormat(config);
  const isWorldBookEntries = isWorldBookEntriesContext(fieldName, valueType, config);

  const allNames = isWorldBookEntries
    ? await listRelativeFilesRecursively(fullPath)
    : (await readdir(fullPath, { withFileTypes: true }))
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name);

  // yaml 存储：额外兼容历史 .json 文件（tavern_helper 脚本从旧 JSON 拆分格式迁移）；
  // 但当同 basename 的新格式 .yaml 已存在时忽略 .json，避免迁移期同一脚本重复加载
  const yamlBasenames = new Set(
    allNames
      .filter((name) => /\.ya?ml$/i.test(name))
      .map((name) => path.parse(name).name),
  );

  const isGreeting = fieldName === "message" || fieldName === "group_only_greetings";
  const skipped: string[] = [];
  const entries = allNames
    .filter((filename) => {
      const lower = filename.toLowerCase();
      if (isGreeting && valueType === "string" && !lower.endsWith(".md")) {
        skipped.push(filename);
        return false;
      }
      if (valueType !== "dict") {
        return true;
      }
      if (storageFormat === "json") {
        return lower.endsWith(".json");
      }
      if (config.split_content_to_js === true && lower.endsWith(".json")) {
        return !yamlBasenames.has(path.parse(filename).name);
      }
      return lower.endsWith(".yaml") || lower.endsWith(".yml");
    })
    .sort(compareArrayFilenames);

  if (skipped.length > 0) {
    console.warn(`⚠️ 警告：已跳过 ${fullPath} 中的非 Markdown 文件：${skipped.join("、")}`);
  }

  if (fieldName === "message") {
    const invalid = entries.filter((filename) => !/^\d+\.md$/i.test(filename));
    if (invalid.length > 0) {
      throw new Error(
        `message 目录仅允许纯数字文件名（如 1.md, 2.md）。发现无效文件: ${invalid.join(", ")}`,
      );
    }

    entries.sort(
      (a, b) =>
        Number(path.parse(a).name) - Number(path.parse(b).name),
    );
  }

  const loaded: Array<{ filename: string; item: unknown }> = [];
  for (const filename of entries) {
    const absoluteFilePath = path.join(fullPath, filename);
    const yamlDirPath = path.dirname(absoluteFilePath);
    const yamlFilename = path.basename(filename);

    const rawItem = await readValue(absoluteFilePath, valueType, storageFormat);
    let item = await maybeHydrateContentFile(
      rawItem,
      config,
      valueType,
      yamlDirPath,
      yamlFilename,
    );

    if (isRecord(item)) {
      // 把磁盘上的源文件名 basename（不含扩展名）记到 _filename，
      // 让下次 dump 能写回到同一个文件名（即使 user 改了 name 字段或自定义了文件名）。
      const sourceBasename = path.parse(yamlFilename).name;
      const merged: Record<string, unknown> = {
        ...item,
        _filename: sourceBasename,
      };
      if (isWorldBookEntries) {
        merged.path_chain = toPosixRelativePath(fullPath, yamlDirPath);
      }
      item = merged;
    }

    if (item || valueType === "string") {
      loaded.push({ filename, item });
    }
  }

  let items = loaded.map((entry) => entry.item);

  // 迁移收敛（jsMode + yaml 存储）：旧 .json 条目若与 .yaml 条目身份重复
  // （id 一致；无 id 时 name 一致），丢弃 .json 条目。覆盖脚本数组在迁移后
  // 被编辑的场景：zfill 宽度变化（1_s1.json vs 001_s1.yaml）与重排
  // （2_X.json 陈旧 vs 4_X.yaml 新鲜）都会令 basename 匹配失效，只能按身份去重。
  if (
    config.split_content_to_js === true &&
    valueType === "dict" &&
    storageFormat === "yaml" &&
    loaded.some((entry) => /\.json$/i.test(entry.filename)) &&
    loaded.some((entry) => /\.ya?ml$/i.test(entry.filename))
  ) {
    const isYamlEntry = (entry: { filename: string }): boolean =>
      /\.ya?ml$/i.test(entry.filename);
    const yamlIds = new Set(
      loaded
        .filter(isYamlEntry)
        .map((entry) => entry.item)
        .filter((item): item is Record<string, unknown> => isRecord(item))
        .map((item) => item.id)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    );
    const yamlNames = new Set(
      loaded
        .filter(isYamlEntry)
        .map((entry) => entry.item)
        .filter((item): item is Record<string, unknown> => isRecord(item))
        .map((item) => item.name)
        .filter((name): name is string => typeof name === "string" && name.length > 0),
    );
    items = loaded
      .filter((entry) => {
        if (!/\.json$/i.test(entry.filename) || !isRecord(entry.item)) {
          return true;
        }
        const id = typeof entry.item.id === "string" ? entry.item.id : "";
        const name = typeof entry.item.name === "string" ? entry.item.name : "";
        if (id && yamlIds.has(id)) {
          return false;
        }
        if (!id && name && yamlNames.has(name)) {
          return false;
        }
        return true;
      })
      .map((entry) => entry.item);
  }

  if (isWorldBookEntries) {
    items.sort((a, b) => (isRecord(a) ? Number(a.index ?? 0) : 0) - (isRecord(b) ? Number(b.index ?? 0) : 0));
  }

  return items;
}

export async function loadDictField(
  config: FieldConfig,
  basePath: string,
  fieldName: string,
): Promise<Record<string, unknown>> {
  const fullPath = path.join(basePath, fieldName);
  if (!existsSync(fullPath)) {
    return {};
  }

  const result: Record<string, unknown> = {};
  const valueType = config.value_type ?? "string";

  if (config.file_pattern) {
    const entries = (await readdir(fullPath, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && entry.name !== "_metadata.yaml")
      .map((entry) => entry.name);

    for (const filename of entries) {
      let key: string;

      if (config.file_pattern.endsWith(".md") && filename.endsWith(".md")) {
        key = filename.slice(0, -3);
      } else if (config.file_pattern.endsWith(".yaml") && filename.endsWith(".yaml")) {
        key = filename.slice(0, -5);
      } else {
        key = path.parse(filename).name;
      }

      result[key] = await readValue(path.join(fullPath, filename), valueType);
    }

    return result;
  }

  const metadataPath = path.join(fullPath, "_metadata.yaml");
  if (!existsSync(metadataPath)) {
    return result;
  }

  const content = await readFile(metadataPath, "utf-8");
  const loaded = YAML.parse(content);
  return isRecord(loaded) ? loaded : result;
}

export async function loadNestedField(
  config: FieldConfig,
  basePath: string,
  fieldName: string,
): Promise<Record<string, unknown>> {
  const fullPath = path.join(basePath, fieldName);
  if (!existsSync(fullPath)) {
    return {};
  }

  let result: Record<string, unknown> = {};
  const metadataPath = path.join(fullPath, "_metadata.yaml");
  if (existsSync(metadataPath)) {
    const content = await readFile(metadataPath, "utf-8");
    const loaded = YAML.parse(content);
    if (isRecord(loaded)) {
      result = loaded;
    }
  }

  const fieldsConfig = config.fields ?? {};
  for (const [subFieldName, subFieldConfig] of Object.entries(fieldsConfig)) {
    if (!subFieldConfig.enabled) {
      continue;
    }

    const maybePath = result[subFieldName];
    // 同 rebuild.ts 的修复：路径标记可能是绝对路径或相对路径，
    // 不再做前缀匹配，仅判断"是字符串"即视为路径标记并展开。
    if (typeof maybePath !== "string") {
      continue;
    }

    if (subFieldConfig.type === "array") {
      result[subFieldName] = await loadArrayField(subFieldConfig, fullPath, subFieldName);
    } else if (subFieldConfig.type === "dict") {
      result[subFieldName] = await loadDictField(subFieldConfig, fullPath, subFieldName);
    } else if (subFieldConfig.type === "nested") {
      // 二级 nested：递归加载子字段（如 extensions.tavern_helper = { scripts, variables }）
      result[subFieldName] = await loadNestedField(subFieldConfig, fullPath, subFieldName);
    } else if (subFieldConfig.type === "string") {
      const filename = subFieldConfig.filename ?? `${subFieldName}.md`;
      result[subFieldName] = await loadStringField(fullPath, filename);
    }
  }

  if (fieldName === "world_book") {
    const entriesPath = path.join(fullPath, "entries");
    const folderPathsFromDirs = existsSync(entriesPath)
      ? dedupeAndSortPathChains(await listRelativeDirectoriesRecursively(entriesPath))
      : [];

    const folderPathsFromEntries = Array.isArray(result.entries)
      ? dedupeAndSortPathChains(
          result.entries
            .filter((entry): entry is Record<string, unknown> => isRecord(entry))
            .map((entry) => String(entry.path_chain ?? "")),
        )
      : [];

    result.folder_paths = dedupeAndSortPathChains([...folderPathsFromDirs, ...folderPathsFromEntries]);
  }

  return result;
}
