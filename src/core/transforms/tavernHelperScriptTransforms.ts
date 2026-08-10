/**
 * 酒馆助手（Tavern-Helper / JS-Slash-Runner）脚本的「新格式 ↔ 旧格式」转换。
 *
 * 新格式（插件导出 JSON 的单对象形态，见 JS-Slash-Runner src/type/scripts.ts）：
 * - Script:       { type, enabled, name, id, content, info,
 *                   button: { enabled, buttons: [{name, visible}] },
 *                   data, export_with: { data, button } }
 * - ScriptFolder: { type:'folder', enabled, name, id, icon, color, scripts: Script[] }
 *
 * 旧格式（角色卡 extensions.TavernHelper_scripts 数组元素，见 src/type/backward.ts）：
 * - 裸 ScriptData: { enabled, name, id, content, info, buttons: [{name, visible}], data }
 * - 包装:          { type:'script', value: ScriptData }
 * - 文件夹:        { type:'folder', id, name, icon, color, value: ScriptData[] }
 */

type AnyRecord = Record<string, unknown>;

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pickStr(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function pickBool(v: unknown, fallback = false): boolean {
  return typeof v === "boolean" ? v : fallback;
}

function pickRecord(v: unknown): AnyRecord {
  return isRecord(v) ? v : {};
}

/** 解析按钮数组（缺字段用默认值兜底），非数组返回空数组 */
function pickButtons(v: unknown): { name: string; visible: boolean }[] {
  if (!Array.isArray(v)) return [];
  const buttons: { name: string; visible: boolean }[] = [];
  for (const b of v) {
    if (isRecord(b)) {
      buttons.push({ name: pickStr(b.name), visible: pickBool(b.visible) });
    }
  }
  return buttons;
}

/** 剥离 dump/load 通道的内部字段（不是卡数据） */
function stripInternalFields(obj: AnyRecord): AnyRecord {
  const { _filename, path_chain, ...rest } = obj;
  return rest;
}

/** 新 Script 判据：含 button（对象）且含 content */
function isNewScript(v: AnyRecord): boolean {
  return isRecord(v.button) && "content" in v;
}

/** 新文件夹判据：含 scripts 数组 */
function isNewFolder(v: AnyRecord): boolean {
  return Array.isArray(v.scripts);
}

/** 旧文件夹判据：含 type:'folder' 且含 value 数组 */
function isOldFolder(v: AnyRecord): boolean {
  return v.type === "folder" && Array.isArray(v.value);
}

/**
 * 新 Script → 旧 ScriptData（裸形态）。
 * button.buttons 展平为顶层 buttons，丢弃 type / export_with / button.enabled / button，
 * 保留 enabled / name / id / content / info / data。
 * 幂等：输入已是旧格式（顶层含 buttons 且无 button 对象）时原样返回。
 */
export function tavernHelperScriptNewToLegacy(script: unknown): unknown {
  if (!isRecord(script)) {
    // 未知/缺字段用默认值兜底
    return { enabled: false, name: "", id: "", content: "", info: "", buttons: [], data: {} };
  }
  // 幂等保护：已是旧格式（顶层 buttons 数组且无 button 对象）直接原样返回
  if (Array.isArray(script.buttons) && !isRecord(script.button)) {
    return script;
  }
  const button = isRecord(script.button) ? script.button : {};
  return {
    enabled: pickBool(script.enabled),
    name: pickStr(script.name),
    id: pickStr(script.id),
    content: pickStr(script.content),
    info: pickStr(script.info),
    buttons: pickButtons(button.buttons),
    data: pickRecord(script.data),
  };
}

/**
 * 旧 ScriptData → 新 Script。
 * 顶层 buttons 收进 button.buttons（button.enabled 补 true），补 type:'script' 与
 * export_with:{data:true,button:true}。
 * 幂等：输入已是新格式（含 button 对象且含 content）时原样返回。
 */
export function tavernHelperScriptLegacyToNew(script: unknown): unknown {
  if (!isRecord(script)) {
    // 未知/缺字段用默认值兜底
    return {
      type: "script",
      enabled: false,
      name: "",
      id: "",
      content: "",
      info: "",
      button: { enabled: true, buttons: [] },
      data: {},
      export_with: { data: true, button: true },
    };
  }
  // 幂等保护：已是新格式（含 button 对象且含 content）直接原样返回
  if (isNewScript(script)) {
    return script;
  }
  return {
    type: "script",
    enabled: pickBool(script.enabled),
    name: pickStr(script.name),
    id: pickStr(script.id),
    content: pickStr(script.content),
    info: pickStr(script.info),
    button: { enabled: true, buttons: pickButtons(script.buttons) },
    data: pickRecord(script.data),
    export_with: { data: true, button: true },
  };
}

/** 旧元素 → 新元素（ToRepo 用，递归处理文件夹，剥离内部字段） */
function tavernHelperScriptLegacyElementToNew(element: unknown): unknown {
  if (!isRecord(element)) return element;
  // 旧文件夹 → 新文件夹：value: ScriptData[] → scripts: 新Script[]
  if (isOldFolder(element)) {
    const folder: AnyRecord = {
      type: "folder",
      enabled: pickBool(element.enabled, true),
      name: pickStr(element.name),
      id: pickStr(element.id),
      icon: pickStr(element.icon),
      color: pickStr(element.color),
      scripts: (element.value as unknown[]).map((s) => tavernHelperScriptLegacyToNew(s)),
    };
    return stripInternalFields(folder);
  }
  // 新文件夹（幂等）
  if (isNewFolder(element)) {
    return stripInternalFields(element);
  }
  // 旧包装 {type:'script', value: ScriptData}
  if (element.type === "script" && isRecord(element.value)) {
    return stripInternalFields(tavernHelperScriptLegacyToNew(element.value) as AnyRecord);
  }
  // 新 Script（幂等）
  if (isNewScript(element)) {
    return stripInternalFields(element);
  }
  // 旧裸 ScriptData
  return stripInternalFields(tavernHelperScriptLegacyToNew(element) as AnyRecord);
}

/** 新元素 → 旧元素（ToLegacy 用，递归处理文件夹，剥离内部字段） */
function tavernHelperScriptNewElementToLegacy(element: unknown): unknown {
  if (!isRecord(element)) return element;
  // 新文件夹 → 旧文件夹：scripts: 新Script[] → value: 旧ScriptData[]
  if (isNewFolder(element)) {
    return {
      type: "folder",
      id: pickStr(element.id),
      name: pickStr(element.name),
      icon: pickStr(element.icon),
      color: pickStr(element.color),
      value: (element.scripts as unknown[]).map((s) => tavernHelperScriptNewToLegacy(s)),
    };
  }
  // 旧文件夹（幂等）
  if (isOldFolder(element)) {
    return stripInternalFields(element);
  }
  // 新 Script → 旧包装 {type:'script', value: ScriptData}
  if (isNewScript(element)) {
    return stripInternalFields({
      type: "script",
      value: tavernHelperScriptNewToLegacy(element),
    });
  }
  // 旧包装（幂等）
  if (element.type === "script" && isRecord(element.value)) {
    return stripInternalFields(element);
  }
  // 旧裸 ScriptData（幂等）
  return stripInternalFields(element);
}

/**
 * 把 extensions.TavernHelper_scripts 数组每个元素从旧格式转成新格式（就地修改），
 * 供 repo 拆分时写出可被插件直接导入的 JSON。文件夹递归处理，并剥离 _filename/path_chain
 * 等 dump/load 通道的内部字段。若字段不存在或不是数组则不动。
 */
export function transformExtensionsTavernHelperScriptsToRepo(
  extensions: Record<string, unknown> | undefined,
): void {
  if (!extensions) return;
  const list = extensions.TavernHelper_scripts;
  if (!Array.isArray(list)) return;
  extensions.TavernHelper_scripts = list.map(tavernHelperScriptLegacyElementToNew);
}

/**
 * 反向：把 extensions.TavernHelper_scripts 数组每个元素从新格式转成旧格式（就地修改），
 * 供 build 时还原酒馆旧数组。文件夹递归处理，并剥离 _filename/path_chain 内部字段。
 * 若字段不存在或不是数组则不动。
 */
export function transformExtensionsTavernHelperScriptsToLegacy(
  extensions: Record<string, unknown> | undefined,
): void {
  if (!extensions) return;
  const list = extensions.TavernHelper_scripts;
  if (!Array.isArray(list)) return;
  extensions.TavernHelper_scripts = list.map(tavernHelperScriptNewElementToLegacy);
}
