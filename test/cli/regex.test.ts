import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import YAML from "yaml";

import { runBuildCommand } from "../../src/cli/commands/build.js";
import { runRepoCommand } from "../../src/cli/commands/repo.js";
import { registerCommands } from "../../src/cli/registry.js";
import { regexScriptNativeToClean } from "../../src/core/transforms/regexScriptTransforms.js";
import { gif, uri } from "../fixtures/inlineImages.js";
import { regexCard, regexScript, scripts } from "../fixtures/regexScripts.js";

const template = fileURLToPath(new URL("../../src/空卡.png", import.meta.url));
const cwd = process.cwd();
let temp: string;

beforeEach(async () => {
  temp = await mkdtemp(path.join(tmpdir(), "ecc-regex-"));
  process.chdir(temp);
  vi.spyOn(console, "log").mockImplementation(() => {});
  await writeFile("Mira.json", JSON.stringify(regexCard()), "utf-8");
});

afterEach(async () => {
  vi.restoreAllMocks();
  process.chdir(cwd);
  await rm(temp, { recursive: true, force: true });
});

async function run(...args: string[]) {
  const program = new Command().exitOverride();
  registerCommands(program);
  await program.parseAsync(["regex", "export", ...args], { from: "user" });
}

async function json(file: string) {
  return JSON.parse(await readFile(file, "utf-8"));
}

describe("ecc regex export", () => {
  it("内置空卡的原生脚本不会被二次转换，合并单条仍是数组", async () => {
    await run(template, "--single", "1", "-o", "导出/脚本.json");
    const script = await json("导出/脚本.json");
    expect(script).toMatchObject({ scriptName: "正则脚本1", placement: [1], replaceString: "替换为1" });
    expect(script).not.toHaveProperty("contributors");
    expect(script).not.toHaveProperty("data");
    await run(template, "--merge", "--select", "1");
    expect(await json("空卡_正则.json")).toEqual([script]);
    await runRepoCommand(template, {});
    await run("空卡", "--single", "1");
    expect(await json("1_正则脚本1.json")).toEqual(script);
  });

  it.each([
    { select: [], indices: [0, 1, 2] },
    { select: ["--select", "3, 1"], indices: [0, 2] },
    { select: ["--select", "2"], indices: [1] },
  ])("逐条与合并结果等价，保留重名、停用、扩展和原顺序 $select", async ({ select, indices }) => {
    await run("Mira.json", "--split", ...select, "-o", "脚本");
    await run("Mira.json", "--merge", ...select, "-o", "合并.json");
    const names = (await readdir("脚本")).sort();
    expect(names).toEqual(indices.map((i) => ["1_状态栏_日_夜.json", "2_其他.json", "3_状态栏_日_夜.json"][i]));
    const separate = await Promise.all(names.map((name) => json(path.join("脚本", name))));
    expect(separate).toEqual(indices.map((i) => scripts[i]));
    expect(await json("合并.json")).toEqual(separate);
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining(`已导出 ${indices.length} 条`));
  });

  it("兼容新旧格式混排和仓库内部标记，保留未知字段和数字位置", async () => {
    const clean = regexScriptNativeToClean(scripts[2]);
    const mixed = [
      { ...regexScript, _filename: "不导出" },
      { ...clean, _filename: "不导出", other: { ...(clean.other as object), _filename: "旧字段" }, x: 10 },
    ];
    await writeFile("mixed.json", JSON.stringify(regexCard(mixed)));
    await run("mixed.json", "--merge");
    expect(await json("Mira_正则.json")).toEqual([regexScript, { ...scripts[2], x: 10 }]);
  });

  it("按自定义仓库配置和数字顺序加载，替换后的内嵌图片与整卡构建一致", async () => {
    const config = "自定义.yaml";
    const directory = "自定义正则";
    await writeFile(config, YAML.stringify({
      repositorize: { fields: { extensions: { fields: { regex_scripts: { directory } } } } },
    }));
    await runRepoCommand("Mira.json", { config, splitInlineImages: true });
    const dir = path.join("Mira", "extensions", directory);
    const names = (await readdir(dir)).sort();
    for (const [index, name] of names.entries()) {
      await rename(path.join(dir, name), path.join(dir, [2, 10, 30][index] + "_脚本.yaml"));
    }
    const images = path.join("Mira", "embedded_assets", "images");
    const [file] = await readdir(images);
    const updated = Buffer.from(gif);
    updated[13] = 90;
    await writeFile(path.join(images, file), updated);
    const expected = scripts.map((script) => ({
      ...script, replaceString: script.replaceString.replace(uri("gif", gif), uri("gif", updated)),
    }));
    await run("Mira", "--merge", "-c", config);
    await run("Mira", "--single", "2", "-o", "第二条.json", "-c", config);
    await runBuildCommand("Mira", { config, output: "整卡" });
    const merged = await json("Mira_正则.json");
    expect(merged).toEqual(expected);
    expect(await json("第二条.json")).toEqual(expected[1]);
    expect((await json("整卡.json")).data.extensions.regex_scripts).toEqual(merged);
    expect(JSON.stringify(merged)).not.toMatch(/_filename|ECC_INLINE_IMAGE|contributors/);
  });

  it("文件名过滤路径、控制字符和超长名称，脚本对象仍保留原名", async () => {
    const list = ["../\\:*?\"<>|\x00", "🧩".repeat(100), ""].map((scriptName) => ({ ...regexScript, scriptName }));
    await writeFile("输入.json", JSON.stringify(regexCard(list)));
    await run("输入.json", "--split");
    const names = (await readdir("Mira_正则")).sort();
    expect(names).toEqual(["1_unnamed.json", "2_" + "🧩".repeat(56) + ".json", "3_unnamed.json"]);
    expect(await Promise.all(names.map((name) => json(path.join("Mira_正则", name))))).toEqual(list);
  });

  it("序号跨两位时文件名字典序与原执行顺序相同", async () => {
    const list = Array.from({ length: 12 }, (_, i) => ({ ...regexScript, id: String(i) }));
    await writeFile("输入.json", JSON.stringify(regexCard(list)));
    await run("输入.json", "--split", "--select", "10,2");
    expect((await readdir("Mira_正则")).sort()).toEqual(["02_状态栏_日_夜.json", "10_状态栏_日_夜.json"]);
  });

  it.each([
    [], ["--split", "--merge"], ["--single", "1", "--split"], ["--select", "1"],
    ["--single", "1", "--select", "1"], ["--single", "0"], ["--single", "-1"],
    ["--single", "4"], ["--single", "1,3"], ["--single", "1.5"], ["--merge", "--select", ""],
    ["--merge", "--select", "1,1"], ["--split", "--select", "3,,1"], ["--split", "--select", "1,x"],
  ].map((args) => ({ args })))("拒绝非法模式或序号 $args", async ({ args }) => {
    await expect(run("Mira.json", ...args, "-o", "目标")).rejects.toThrow(/序号|--select/);
    expect(existsSync("目标")).toBe(false);
  });

  it("空列表、缺失与损坏的脚本明确报错", async () => {
    for (const value of [[], null, {}, [null], [1]]) {
      await writeFile("空.json", JSON.stringify(regexCard(value)));
      await expect(run("空.json", "--merge")).rejects.toThrow(/没有可导出|必须是/);
    }
    await expect(run("不存在", "--split")).rejects.toThrow(/不存在/);
    await expect(run(".", "--merge")).rejects.toThrow(/_metadata.yaml/);
    await expect(run("Mira.json", "--split", "-o", "Mira.json")).rejects.toThrow(/目录/);
  });

  it("帮助、缺参、未知选项和多余参数均显示中文提示", async () => {
    const out = vi.fn();
    const program = new Command().exitOverride().configureOutput({ writeOut: out, writeErr: out });
    registerCommands(program);
    const command = program.commands.find((cmd) => cmd.name() === "regex")!.commands[0];
    expect(command.helpInformation()).toMatch(/用法：.*regex export/);
    expect(command.helpInformation()).toContain("选项：");
    for (const args of [["--single"], ["--merge"], ["Mira.json", "--bad"], ["Mira.json", "--split", "2"]]) {
      await expect(program.parseAsync(["regex", "export", ...args], { from: "user" })).rejects.toThrow();
    }
    const messages = out.mock.calls.flat().join("");
    for (const text of ["缺少参数", "请指定角色卡", "未知选项", "只能指定一个输入"]) expect(messages).toContain(text);
  });

  it("不覆盖源卡或已有输出，后续文件冲突时不会先写入前几条", async () => {
    await mkdir("正则");
    await writeFile("正则/2_其他.json", "已有文件");
    await expect(run("Mira.json", "--split", "-o", "正则")).rejects.toThrow(/已存在/);
    expect(await readdir("正则")).toEqual(["2_其他.json"]);
    await expect(run("Mira.json", "--single", "1", "-o", "正则/2_其他.json")).rejects.toThrow(/已存在/);
    expect(await readFile("正则/2_其他.json", "utf-8")).toBe("已有文件");
    await expect(run("Mira.json", "--merge", "-o", "Mira.json")).rejects.toThrow(/已存在/);
    expect(await json("Mira.json")).toEqual(regexCard());
  });
});
