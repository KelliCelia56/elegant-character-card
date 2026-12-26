import { existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { Command } from "commander";

import { loadCardFromFile } from "../../core/card/loadCard.js";
import { rebuildCard } from "../../core/repository/rebuild.js";
import { parseYamlWithContext } from "../../core/repository/yamlError.js";
import { rebuildWorldBook } from "../../core/worldBook/worldBookRepository.js";
import { printAssetSummary } from "../assetSummary.js";

export interface ValidateOptions {
  config?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** 校验 PNG / JSON 角色卡文件 */
async function validateCardFile(input: string): Promise<void> {
  const loaded = await loadCardFromFile(input, { inlineImages: "scan" });
  const { card, upgradedFromV2 } = loaded;

  console.log("✅ 校验通过");
  console.log(`- 文件: ${input}`);
  console.log(`- 角色名: ${card.data.name}`);
  console.log(`- 创作者: ${card.data.creator}`);
  console.log(`- 规范: ${card.spec} v${card.spec_version}`);
  console.log(`- 设定条目数: ${card.data.world_book?.entries.length ?? 0}`);
  printAssetSummary(loaded);
  if (upgradedFromV2) {
    console.log("- 兼容提示: 输入为 V2，已按 V3 规范完成校验");
  }
}

/** 校验角色卡仓库目录（dry-run 重建整卡） */
async function validateCardRepo(repoDir: string, configPath: string): Promise<void> {
  const card = await rebuildCard(repoDir, configPath);

  console.log("✅ 校验通过（角色卡仓库）");
  console.log(`- 仓库: ${path.resolve(repoDir)}`);
  console.log(`- 角色名: ${card.data.name}`);
  console.log(`- 规范: ${card.spec} v${card.spec_version}`);
  console.log(`- 设定条目数: ${card.data.world_book?.entries.length ?? 0}`);
  printAssetSummary({ card });
}

/** 校验世界书仓库目录（dry-run 重建世界书） */
async function validateWorldBookRepo(repoDir: string, configPath: string): Promise<void> {
  const worldBook = await rebuildWorldBook(repoDir, configPath);

  console.log("✅ 校验通过（世界书仓库）");
  console.log(`- 仓库: ${path.resolve(repoDir)}`);
  console.log(`- 世界书名: ${worldBook.name ?? "(未命名)"}`);
  console.log(`- 条目数: ${worldBook.entries.length}`);
  console.log(`- 文件夹数: ${worldBook.folder_paths.length}`);
}

export async function runValidateCommand(
  input: string,
  options: ValidateOptions = {},
): Promise<void> {
  if (!existsSync(input)) {
    throw new Error(`输入文件不存在: ${input}`);
  }

  // 目录输入：先按角色卡仓库识别（_metadata.yaml 含 data 区），再识别世界书仓库（有 entries/）
  if (statSync(input).isDirectory()) {
    // 统一解析为绝对路径，保证 YAML 报错信息与摘要中的路径都是绝对路径
    const repoDir = path.resolve(input);
    const configPath = options.config ?? "config.yaml";
    const metadataPath = path.join(repoDir, "_metadata.yaml");
    if (!existsSync(metadataPath)) {
      throw new Error(`目录不是有效仓库（缺少 _metadata.yaml）: ${input}`);
    }

    const metadataContent = await readFile(metadataPath, "utf-8");
    const metadata = parseYamlWithContext(metadataContent, metadataPath);
    if (isRecord(metadata) && isRecord(metadata.data)) {
      await validateCardRepo(repoDir, configPath);
      return;
    }
    if (existsSync(path.join(repoDir, "entries"))) {
      await validateWorldBookRepo(repoDir, configPath);
      return;
    }
    throw new Error(`目录不是有效的角色卡/世界书仓库: ${input}`);
  }

  const ext = path.extname(input).toLowerCase();
  if (ext !== ".png" && ext !== ".json") {
    throw new Error("validate 输入必须是 PNG/JSON 文件或仓库目录");
  }

  await validateCardFile(input);
}

export function registerValidateCommand(program: Command): void {
  program
    .command("validate")
    .description("验证角色卡文件（PNG/JSON）或角色卡/世界书仓库目录")
    .argument("<input>", "输入 PNG/JSON 文件或仓库目录")
    .option("-c, --config <file>", "配置文件路径（仓库目录校验时使用）", "config.yaml")
    .action(runValidateCommand);
}
