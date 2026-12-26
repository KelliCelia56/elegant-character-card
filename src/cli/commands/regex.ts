import { existsSync, lstatSync, statSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { Command, Help, type ErrorOptions } from "commander";

import { loadCardFromFile } from "../../core/card/loadCard.js";
import { sanitizeFilename } from "../../core/repository/fieldHandlers.js";
import { rebuildCard } from "../../core/repository/rebuild.js";
import { regexScriptCleanToNative } from "../../core/transforms/regexScriptTransforms.js";

export interface RegexExportOptions {
  single?: string | number;
  split?: boolean;
  merge?: boolean;
  select?: string;
  output?: string;
  config?: string;
}

function selectedNumbers(options: RegexExportOptions, total: number): number[] {
  const { single, select } = options;
  const tokens = single !== undefined ? [String(single)] : select?.split(",");
  if (!tokens) return Array.from({ length: total }, (_, i) => i + 1);

  const selected = new Set<number>();
  for (const token of tokens) {
    const number = Number(token);
    if (!/^[1-9]\d*$/.test(token.trim()) || number > total) {
      throw new Error(`正则序号“${token}”无效，请输入 1 到 ${total} 的整数。`);
    }
    if (selected.has(number)) throw new Error(`正则序号重复：${number}`);
    selected.add(number);
  }
  return [...selected].sort((a, b) => a - b);
}

function safeName(value: unknown): string {
  // 按完整字符截断，给序号、后缀和多字节字符留出空间。
  const name = typeof value === "string" ? value.replace(/[\x00-\x1f\x7f]/g, "_") : "";
  return sanitizeFilename(Array.from(name).slice(0, 56).join(""));
}

async function writeJsonFiles(files: { file: string; data: unknown }[]): Promise<void> {
  // 先检查整批，再以独占模式创建，避免预检之后出现的同名文件被覆盖。
  for (const { file } of files) {
    if (lstatSync(file, { throwIfNoEntry: false })) {
      throw new Error(`目标已存在，未覆盖：${file}。请更换输出路径。`);
    }
  }
  const directory = path.dirname(files[0].file);
  try {
    await mkdir(directory, { recursive: true });
  } catch (error) {
    throw new Error(`无法创建输出目录 ${directory}：${error instanceof Error ? error.message : error}`);
  }
  for (const { file, data } of files) {
    try {
      await writeFile(file, JSON.stringify(data, null, 4) + "\n", { encoding: "utf-8", flag: "wx" });
    } catch (error) {
      throw new Error(`无法写入正则文件 ${file}：${error instanceof Error ? error.message : error}`);
    }
  }
}

export async function runRegexExportCommand(input: string, options: RegexExportOptions): Promise<void> {
  const { single, split, merge, select, output } = options;
  if ([single !== undefined, split, merge].filter(Boolean).length !== 1) {
    throw new Error("请从 --single <序号>、--split、--merge 中选择且仅选择一种导出方式。");
  }
  if (single !== undefined && select !== undefined) {
    throw new Error("--select 仅适用于 --split 或 --merge，不能与 --single 同用。");
  }
  if (output !== undefined && !output.trim()) throw new Error("输出路径不能为空。");
  if (!existsSync(input)) throw new Error(`输入文件或仓库不存在：${input}`);
  const repository = statSync(input).isDirectory();
  if (repository && !existsSync(path.join(input, "_metadata.yaml"))) {
    throw new Error(`角色卡仓库缺少 _metadata.yaml：${input}`);
  }
  let card;
  try {
    card = repository
      ? await rebuildCard(input, options.config)
      : (await loadCardFromFile(input)).card;
  } catch (error) {
    throw new Error(`读取角色卡失败 ${input}：${error instanceof Error ? error.message : error}`);
  }
  const scripts = card.data.extensions.regex_scripts;
  if (scripts != null && !Array.isArray(scripts)) {
    throw new Error("角色卡的 data.extensions.regex_scripts 必须是数组。");
  }
  if (!scripts?.length) throw new Error("角色卡中没有可导出的正则脚本。");

  const selected = selectedNumbers(options, scripts.length).map((number) => {
    const script = scripts[number - 1];
    if (!script || typeof script !== "object" || Array.isArray(script)) {
      throw new Error(`第 ${number} 条正则脚本必须是对象。`);
    }
    const data = regexScriptCleanToNative(script);
    const prefix = String(number).padStart(String(scripts.length).length, "0");
    return { data, name: `${prefix}_${safeName(data.scriptName)}.json` };
  });

  const base = `${safeName(card.data.name)}_正则`;
  const destination = output ?? (split ? base : merge ? `${base}.json` : selected[0].name);
  if (split && existsSync(destination) && !statSync(destination).isDirectory()) {
    throw new Error(`逐条导出的输出路径必须是目录：${destination}`);
  }
  const files = split
    ? selected.map(({ data, name }) => ({ file: path.join(destination, name), data }))
    : [{ file: destination, data: merge ? selected.map(({ data }) => data) : selected[0].data }];
  await writeJsonFiles(files);

  const disabled = selected.filter(({ data }) => data.disabled === true).length;
  console.log(`✅ 正则导出完成：共 ${scripts.length} 条，已导出 ${selected.length} 条（停用 ${disabled} 条），生成 ${files.length} 个 JSON 文件。`);
  console.log(`- 输出${split ? "目录" : "文件"}：${destination}`);
}

// 只本地化本命令的参数解析提示，避免改写其他命令共用的输出配置。
class RegexCommand extends Command {
  override createCommand(name?: string): Command {
    return new RegexCommand(name);
  }

  override error(message: string, options?: ErrorOptions): never {
    const arg = message.match(/'([^']+)'/)?.[1] ?? "";
    const messages: Record<string, string> = {
      "commander.missingArgument": "请指定角色卡 PNG、JSON 文件或仓库目录。",
      "commander.excessArguments": "只能指定一个输入，路径包含空格时请用引号包裹。",
      "commander.optionMissingArgument": `选项 ${arg} 缺少参数。`,
      "commander.unknownOption": `未知选项：${arg}`,
      "commander.unknownCommand": `未知正则子命令：${arg}`,
    };
    super.error(messages[options?.code ?? ""] ?? message, options);
  }
}

export function registerRegexCommand(program: Command): void {
  const regex = new RegexCommand("regex").copyInheritedSettings(program)
    .description("独立处理角色卡中的正则脚本")
    .allowExcessArguments(false)
    .showHelpAfterError("运行 ecc regex export --help 查看用法。")
    .configureHelp({
      formatHelp: (cmd, helper) => new Help().formatHelp(cmd, helper)
        .replace(/^Usage: /m, "用法：").replace(/^Arguments:$/m, "参数：")
        .replace(/^Options:$/m, "选项：").replace(/^Commands:$/m, "子命令：")
        .replaceAll("[options]", "[选项]").replaceAll("[command]", "[命令]"),
    })
    .helpOption("-h, --help", "显示命令帮助")
    .helpCommand("help [命令]", "查看子命令帮助");
  program.addCommand(regex);

  regex.command("export")
    .description("导出 SillyTavern 原生正则 JSON，必须选择一种导出方式，不覆盖已有文件")
    .argument("<输入>", "角色卡 PNG、JSON 文件或 ECC 角色卡仓库目录")
    .option("--single <序号>", "单独导出一个脚本对象，序号从 1 开始")
    .option("--split", "逐条导出，按原序号和安全脚本名生成独立 JSON 文件")
    .option("--merge", "合并为一个 JSON 数组，只有一条时仍为数组")
    .option("--select <列表>", "配合 --split 或 --merge，逗号分隔序号（如 1,3），默认全部，保持原顺序")
    .option("-o, --output <路径>", "输出文件名或逐条导出目录，默认使用 序号_脚本名.json、角色名_正则.json 或 角色名_正则/")
    .option("-c, --config <文件>", "仓库配置文件（默认 config.yaml）")
    .helpOption("-h, --help", "显示命令帮助")
    .addHelpText("after", `
示例：
  ecc regex export Mira --single 2 -o 状态栏.json
  ecc regex export Mira.png --split -o 正则目录
  ecc regex export Mira.json --merge -o 全部正则.json
  ecc regex export Mira --split --select 1,3 -c 自定义.yaml -o 部分正则
  ecc regex export Mira --merge --select 1,3 -o 部分正则.json`)
    .action(runRegexExportCommand);
}
