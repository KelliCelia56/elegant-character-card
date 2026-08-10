import { existsSync } from "node:fs";
import path from "node:path";

import { Command } from "commander";

import { loadCardFromFile } from "../../core/card/loadCard.js";
import type { CharacterCardV3, LorebookEntry } from "../../core/models/cardSchemas.js";
import { rebuildCard } from "../../core/repository/rebuild.js";

export interface LintOptions {
  /** 仓库输入时使用的配置文件路径（默认 config.yaml） */
  config?: string;
}

type LintLevel = "error" | "warn";

interface LintIssue {
  level: LintLevel;
  kind: "world_book" | "regex_scripts";
  /** 世界书条目 index；regex_scripts 或非单条归属时为 -1 */
  entryIndex: number;
  entryName: string;
  message: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * 世界书条目一致性检查：
 * - index 重复 → error
 * - index 数字排序后存在空洞（如 1,2,4）→ warning
 * - key 为空数组或全空串 → warning
 * - name（comment）重复 → warning
 * - enabled === true 但 content 为空 → warning
 */
function lintWorldBookIssues(entries: LorebookEntry[]): LintIssue[] {
  const issues: LintIssue[] = [];

  // 1. index 重复 → error
  const indexCounts = new Map<number, number>();
  for (const entry of entries) {
    indexCounts.set(entry.index, (indexCounts.get(entry.index) ?? 0) + 1);
  }
  for (const [index, count] of indexCounts) {
    if (count <= 1) {
      continue;
    }
    for (const entry of entries) {
      if (entry.index === index) {
        issues.push({
          level: "error",
          kind: "world_book",
          entryIndex: index,
          entryName: entry.name,
          message: `index 重复（#${index} 出现 ${count} 次）`,
        });
      }
    }
  }

  // 2. index 空洞 → warning（如 1,2,4）
  const sortedIndexes = [...indexCounts.keys()].sort((a, b) => a - b);
  if (sortedIndexes.length > 1) {
    const min = sortedIndexes[0];
    const max = sortedIndexes[sortedIndexes.length - 1];
    if (max - min + 1 > sortedIndexes.length) {
      issues.push({
        level: "warn",
        kind: "world_book",
        entryIndex: -1,
        entryName: "",
        message: `index 不连续（${min}~${max} 之间存在空洞）`,
      });
    }
  }

  // 3. key 为空数组或全空串 → warning
  for (const entry of entries) {
    if (entry.key.length === 0 || entry.key.every((k) => k.trim() === "")) {
      issues.push({
        level: "warn",
        kind: "world_book",
        entryIndex: entry.index,
        entryName: entry.name,
        message: "key 为空",
      });
    }
  }

  // 4. name（comment）重复 → warning
  const nameCounts = new Map<string, number>();
  for (const entry of entries) {
    const name = entry.name.trim();
    if (name === "") {
      continue;
    }
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }
  for (const [name, count] of nameCounts) {
    if (count <= 1) {
      continue;
    }
    for (const entry of entries) {
      if (entry.name.trim() === name) {
        issues.push({
          level: "warn",
          kind: "world_book",
          entryIndex: entry.index,
          entryName: entry.name,
          message: `名称重复（"${name}" 出现 ${count} 次）`,
        });
      }
    }
  }

  // 5. enabled 但 content 为空 → warning
  for (const entry of entries) {
    if (entry.enabled && entry.content.trim() === "") {
      issues.push({
        level: "warn",
        kind: "world_book",
        entryIndex: entry.index,
        entryName: entry.name,
        message: "条目已启用但内容为空",
      });
    }
  }

  return issues;
}

/**
 * regex_scripts 名称重复检查 → error。
 * 名称兼容取原生字段 scriptName 与仓库 friendly 格式的 name。
 */
function lintRegexScriptIssues(extensions: Record<string, unknown> | undefined): LintIssue[] {
  const issues: LintIssue[] = [];
  const scripts = extensions?.regex_scripts;
  if (!Array.isArray(scripts)) {
    return issues;
  }

  const names: string[] = [];
  for (const script of scripts) {
    if (!isRecord(script)) {
      continue;
    }
    const name =
      typeof script.name === "string" && script.name.trim() !== ""
        ? script.name
        : typeof script.scriptName === "string" && script.scriptName.trim() !== ""
          ? script.scriptName
          : "";
    names.push(name);
  }

  const nameCounts = new Map<string, number>();
  for (const name of names) {
    if (name === "") {
      continue;
    }
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }
  for (const [name, count] of nameCounts) {
    if (count > 1) {
      issues.push({
        level: "error",
        kind: "regex_scripts",
        entryIndex: -1,
        entryName: name,
        message: `名称重复（"${name}" 出现 ${count} 次）`,
      });
    }
  }

  return issues;
}

/** 逐条输出格式：[error]/[warn] 世界书条目 #<index> <name>: <问题> */
function formatIssue(issue: LintIssue): string {
  const level = issue.level === "error" ? "error" : "warn";
  if (issue.kind === "regex_scripts") {
    return `[${level}] regex_scripts 脚本 "${issue.entryName}": ${issue.message}`;
  }
  if (issue.entryIndex < 0) {
    return `[${level}] 世界书: ${issue.message}`;
  }
  return `[${level}] 世界书条目 #${issue.entryIndex} ${issue.entryName}: ${issue.message}`;
}

export async function runLintCommand(input: string, options: LintOptions): Promise<void> {
  if (!existsSync(input)) {
    throw new Error(`输入文件不存在: ${input}`);
  }

  let card: CharacterCardV3;
  if (existsSync(path.join(input, "_metadata.yaml"))) {
    // 角色卡仓库目录 → 重建为卡
    card = await rebuildCard(input, options.config ?? "config.yaml");
  } else {
    const ext = path.extname(input).toLowerCase();
    if (ext !== ".png" && ext !== ".json") {
      throw new Error("lint 输入必须是 PNG/JSON 文件或角色卡仓库目录");
    }
    const loaded = await loadCardFromFile(input);
    card = loaded.card;
  }

  const entries = card.data.world_book?.entries ?? [];
  const issues = [
    ...lintWorldBookIssues(entries),
    ...lintRegexScriptIssues(card.data.extensions),
  ];

  for (const issue of issues) {
    console.log(formatIssue(issue));
  }

  const errorCount = issues.filter((issue) => issue.level === "error").length;
  if (errorCount > 0) {
    const summary = issues.map(formatIssue).join("\n");
    throw new Error(`lint 发现 ${errorCount} 个错误、${issues.length - errorCount} 个警告：\n${summary}`);
  }

  if (issues.length === 0) {
    console.log("✅ lint 通过：未发现问题");
  } else {
    console.log(`⚠️ lint 完成：${issues.length} 个警告（无错误）`);
  }
}

export function registerLintCommand(program: Command): void {
  program
    .command("lint")
    .description("对角色卡做一致性检查（PNG/JSON/仓库目录）")
    .argument("<input>", "输入 PNG/JSON 文件或角色卡仓库目录")
    .option("-c, --config <path>", "仓库输入时使用的配置文件路径（默认 config.yaml）")
    .action(runLintCommand);
}
