import { describe, expect, it } from "vitest";

import {
  tavernHelperScriptNewToLegacy,
  tavernHelperScriptLegacyToNew,
  transformExtensionsTavernHelperScriptsToRepo,
  transformExtensionsTavernHelperScriptsToLegacy,
} from "../../../src/core/transforms/tavernHelperScriptTransforms.js";

/** 新格式 Script（插件导出 JSON 的单对象形态） */
const newScript = {
  type: "script",
  enabled: true,
  name: "打招呼",
  id: "11111111-2222-3333-4444-555555555555",
  content: "console.log('hi')",
  info: "测试脚本",
  button: {
    enabled: false,
    buttons: [
      { name: "运行", visible: true },
      { name: "隐藏", visible: false },
    ],
  },
  data: { key: "value" },
  export_with: { data: true, button: true },
};

/** 对应的旧格式裸 ScriptData */
const oldScript = {
  enabled: true,
  name: "打招呼",
  id: "11111111-2222-3333-4444-555555555555",
  content: "console.log('hi')",
  info: "测试脚本",
  buttons: [
    { name: "运行", visible: true },
    { name: "隐藏", visible: false },
  ],
  data: { key: "value" },
};

/** 新 ScriptFolder */
const newFolder = {
  type: "folder",
  enabled: true,
  name: "工具",
  id: "folder-1",
  icon: "🔧",
  color: "#ffffff",
  scripts: [
    {
      type: "script",
      enabled: true,
      name: "子脚本",
      id: "22222222-3333-4444-5555-666666666666",
      content: "alert(1)",
      info: "",
      button: { enabled: true, buttons: [] },
      data: {},
      export_with: { data: true, button: true },
    },
  ],
};

/** 对应的旧文件夹（value 为裸 ScriptData 数组） */
const oldFolder = {
  type: "folder",
  id: "folder-1",
  name: "工具",
  icon: "🔧",
  color: "#ffffff",
  value: [
    {
      enabled: true,
      name: "子脚本",
      id: "22222222-3333-4444-5555-666666666666",
      content: "alert(1)",
      info: "",
      buttons: [],
      data: {},
    },
  ],
};

/** 新→旧后不含 button/enabled/type/export_with，旧→新补回 button/type/export_with 的期望值 */
const oldToNewExpected = {
  type: "script",
  enabled: true,
  name: "打招呼",
  id: "11111111-2222-3333-4444-555555555555",
  content: "console.log('hi')",
  info: "测试脚本",
  button: {
    enabled: true,
    buttons: [
      { name: "运行", visible: true },
      { name: "隐藏", visible: false },
    ],
  },
  data: { key: "value" },
  export_with: { data: true, button: true },
};

describe("tavernHelperScript 新旧格式转换", () => {
  it("新 Script → 旧 ScriptData：button.buttons 展平为顶层 buttons，丢弃 type/export_with/button", () => {
    const result = tavernHelperScriptNewToLegacy(newScript) as Record<string, unknown>;
    expect(result).toEqual(oldScript);
    expect(result).not.toHaveProperty("type");
    expect(result).not.toHaveProperty("button");
    expect(result).not.toHaveProperty("export_with");
  });

  it("旧 ScriptData → 新 Script：顶层 buttons 收进 button.buttons，补 type/export_with", () => {
    const result = tavernHelperScriptLegacyToNew(oldScript) as Record<string, unknown>;
    expect(result).toEqual(oldToNewExpected);
    expect(result.type).toBe("script");
  });

  it("新 ScriptFolder → 旧文件夹：value 数组 + 递归转换 scripts", () => {
    const extensions = { TavernHelper_scripts: [newFolder] };
    transformExtensionsTavernHelperScriptsToLegacy(extensions);
    expect(extensions.TavernHelper_scripts).toEqual([oldFolder]);
  });

  it("旧文件夹 → 新 ScriptFolder：enabled:true 补全 + scripts 数组 + 递归转换", () => {
    const extensions = { TavernHelper_scripts: [oldFolder] };
    transformExtensionsTavernHelperScriptsToRepo(extensions);
    expect(extensions.TavernHelper_scripts).toEqual([newFolder]);
  });

  it("旧 wrapper {type:'script', value} 在 ToRepo 中转为新 Script", () => {
    const extensions = { TavernHelper_scripts: [{ type: "script", value: oldScript }] };
    transformExtensionsTavernHelperScriptsToRepo(extensions);
    expect(extensions.TavernHelper_scripts).toEqual([oldToNewExpected]);
  });

  it("legacy → new → legacy 往返等价（含文件夹 fixture，脚本为插件原生 wrapper 形态）", () => {
    const legacyFixture = [{ type: "script", value: oldScript }, oldFolder];
    const extensions = { TavernHelper_scripts: legacyFixture };
    transformExtensionsTavernHelperScriptsToRepo(extensions);
    transformExtensionsTavernHelperScriptsToLegacy(extensions);
    expect(extensions.TavernHelper_scripts).toEqual(legacyFixture);
  });

  it("new → legacy → new 往返等价（含文件夹 fixture）", () => {
    const roundTripNewFolder = {
      ...newFolder,
      scripts: [{ ...newFolder.scripts[0], button: { enabled: true, buttons: [] } }],
    };
    const extensions = { TavernHelper_scripts: [oldToNewExpected, roundTripNewFolder] };
    transformExtensionsTavernHelperScriptsToLegacy(extensions);
    transformExtensionsTavernHelperScriptsToRepo(extensions);
    expect(extensions.TavernHelper_scripts).toEqual([oldToNewExpected, roundTripNewFolder]);
  });

  it("幂等：已是旧格式的输入喂给 newToLegacy 原样返回", () => {
    expect(tavernHelperScriptNewToLegacy(oldScript)).toBe(oldScript);
  });

  it("幂等：已是新格式的输入喂给 legacyToNew 原样返回", () => {
    expect(tavernHelperScriptLegacyToNew(newScript)).toBe(newScript);
  });

  it("幂等：ToRepo 对已是新格式的元素原样返回", () => {
    const extensions = { TavernHelper_scripts: [newScript] };
    transformExtensionsTavernHelperScriptsToRepo(extensions);
    expect(extensions.TavernHelper_scripts).toEqual([newScript]);
  });

  it("幂等：ToLegacy 对已是旧格式的元素原样返回", () => {
    const extensions = { TavernHelper_scripts: [oldFolder] };
    transformExtensionsTavernHelperScriptsToLegacy(extensions);
    expect(extensions.TavernHelper_scripts).toEqual([oldFolder]);
  });

  it("ToRepo 剥离 _filename/path_chain（wrapper 与文件夹元素）", () => {
    const extensions = {
      TavernHelper_scripts: [
        { type: "script", value: oldScript, _filename: "greet.js", path_chain: "工具/greet" },
        { ...oldFolder, _filename: "folder.json", path_chain: "工具" },
      ],
    };
    transformExtensionsTavernHelperScriptsToRepo(extensions);
    const [script, folder] = extensions.TavernHelper_scripts as Record<string, unknown>[];
    expect(script).not.toHaveProperty("_filename");
    expect(script).not.toHaveProperty("path_chain");
    expect(folder).not.toHaveProperty("_filename");
    expect(folder).not.toHaveProperty("path_chain");
    const scripts = folder.scripts as Record<string, unknown>[];
    for (const s of scripts) {
      expect(s).not.toHaveProperty("_filename");
      expect(s).not.toHaveProperty("path_chain");
    }
  });

  it("ToLegacy 剥离 _filename/path_chain（新 script 与文件夹元素）", () => {
    const extensions = {
      TavernHelper_scripts: [
        { ...newScript, _filename: "greet.js", path_chain: "工具/greet" },
        { ...newFolder, _filename: "folder.json", path_chain: "工具" },
      ],
    };
    transformExtensionsTavernHelperScriptsToLegacy(extensions);
    const [script, folder] = extensions.TavernHelper_scripts as Record<string, unknown>[];
    expect(script).not.toHaveProperty("_filename");
    expect(script).not.toHaveProperty("path_chain");
    expect(folder).not.toHaveProperty("_filename");
    expect(folder).not.toHaveProperty("path_chain");
    const value = folder.value as Record<string, unknown>[];
    for (const s of value) {
      expect(s).not.toHaveProperty("_filename");
      expect(s).not.toHaveProperty("path_chain");
    }
  });

  it("空/undefined 输入安全：undefined 与缺失字段不动", () => {
    expect(() => transformExtensionsTavernHelperScriptsToRepo(undefined)).not.toThrow();
    expect(() => transformExtensionsTavernHelperScriptsToLegacy(undefined)).not.toThrow();
    const noField = { other: 1 };
    transformExtensionsTavernHelperScriptsToRepo(noField);
    expect(noField).toEqual({ other: 1 });
    transformExtensionsTavernHelperScriptsToLegacy(noField);
    expect(noField).toEqual({ other: 1 });
    const badField = { TavernHelper_scripts: "not-an-array" };
    transformExtensionsTavernHelperScriptsToRepo(badField);
    expect(badField).toEqual({ TavernHelper_scripts: "not-an-array" });
  });

  it("空/undefined 输入安全：叶子函数对缺字段用默认值兜底", () => {
    const result = tavernHelperScriptNewToLegacy(undefined) as Record<string, unknown>;
    expect(result).toEqual({
      enabled: false,
      name: "",
      id: "",
      content: "",
      info: "",
      buttons: [],
      data: {},
    });
    const result2 = tavernHelperScriptLegacyToNew(undefined) as Record<string, unknown>;
    expect(result2).toEqual({
      type: "script",
      enabled: false,
      name: "",
      id: "",
      content: "",
      info: "",
      button: { enabled: true, buttons: [] },
      data: {},
      export_with: { data: true, button: true },
    });
  });

  it("缺字段输入按默认值兜底（enabled:false / 空串 / 空数组 / 空对象）", () => {
    const result = tavernHelperScriptNewToLegacy({
      type: "script",
      content: "x",
      button: {},
    }) as Record<string, unknown>;
    expect(result).toEqual({
      enabled: false,
      name: "",
      id: "",
      content: "x",
      info: "",
      buttons: [],
      data: {},
    });
  });
});
