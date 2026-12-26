/**
 * 正则脚本格式转换：SillyTavern 原生 ↔ 项目内部 friendly 格式。
 *
 * 内部 friendly 字段对齐 st-api-wrapper docs/regexScript/get.md：
 *   id, name, enabled, findRegex, replaceRegex, trimRegex,
 *   targets, view, runOnEdit, macroMode, minDepth, maxDepth, other
 *
 * 原生酒馆字段：
 *   id, scriptName, disabled, runOnEdit, findRegex, replaceString,
 *   trimStrings, placement[number], substituteRegex, minDepth, maxDepth,
 *   markdownOnly, promptOnly
 */

type AnyRecord = Record<string, unknown>;

const PLACEMENT_NUM_TO_TARGET: Record<number, string> = {
  1: "userInput",
  2: "aiOutput",
  3: "slashCommands",
  5: "worldBook",
  6: "reasoning",
};

const TARGET_TO_PLACEMENT_NUM: Record<string, number> = Object.fromEntries(
  Object.entries(PLACEMENT_NUM_TO_TARGET).map(([k, v]) => [v, Number(k)]),
);

const SUBSTITUTE_NUM_TO_MACRO: Record<number, string> = {
  0: "none",
  1: "raw",
  2: "escaped",
};

const MACRO_TO_SUBSTITUTE_NUM: Record<string, number> = {
  none: 0,
  raw: 1,
  escaped: 2,
};

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pickStr(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}
function pickBool(v: unknown, fallback = false): boolean {
  return typeof v === "boolean" ? v : fallback;
}
function pickNumOrNull(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return null;
}
function pickStrArr(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function hasNativeFields(script: AnyRecord): boolean {
  return ["scriptName", "placement", "substituteRegex", "replaceString", "trimStrings",
    "markdownOnly", "promptOnly", "disabled"].some((key) => key in script);
}

/**
 * 原生正则脚本对象 → 内部 friendly 对象。
 * 未识别的额外字段会被收集到 `other`，保证往返无损。
 */
export function regexScriptNativeToClean(native: unknown): AnyRecord {
  if (!isRecord(native)) {
    return { other: { _raw: native } };
  }

  // 幂等保护：如果对象已经是 friendly 格式（含 friendly 专属字段且不含 native 专属字段），
  // 直接原样返回，避免把 friendly 字段误塞进 other。
  // 判据：含 name 但不含 scriptName，或者含 targets/macroMode/view/replaceRegex/trimRegex 这些 friendly 专属键。
  const hasFriendlySignal =
    ("name" in native && !("scriptName" in native)) ||
    "targets" in native ||
    "macroMode" in native ||
    "replaceRegex" in native ||
    "trimRegex" in native ||
    ("view" in native && Array.isArray((native as AnyRecord).view));
  if (hasFriendlySignal && !hasNativeFields(native)) {
    return { ...native };
  }

  const {
    id,
    scriptName,
    disabled,
    runOnEdit,
    findRegex,
    replaceString,
    trimStrings,
    placement,
    substituteRegex,
    minDepth,
    maxDepth,
    markdownOnly,
    promptOnly,
    _filename,
    ...rest
  } = native;

  // 新版酒馆或插件的未知数字保留在原位置，避免往返时丢失或重排。
  const targets: (string | number)[] = [];
  if (Array.isArray(placement)) {
    for (const p of placement) {
      if (typeof p === "number") targets.push(PLACEMENT_NUM_TO_TARGET[p] ?? p);
    }
  }

  const view: string[] = [];
  const md = pickBool(markdownOnly, false);
  const pm = pickBool(promptOnly, false);
  if (md) view.push("user");
  if (pm) view.push("model");

  const macroNum =
    typeof substituteRegex === "number" ? substituteRegex : Number(substituteRegex);
  const macroMode = SUBSTITUTE_NUM_TO_MACRO[macroNum] ?? (Number.isFinite(macroNum) ? macroNum : "none");

  const clean: AnyRecord = {
    id: pickStr(id),
    name: pickStr(scriptName),
    enabled: !pickBool(disabled, false),
    findRegex: pickStr(findRegex),
    replaceRegex: pickStr(replaceString),
    trimRegex: pickStrArr(trimStrings),
    targets,
    view,
    runOnEdit: pickBool(runOnEdit, true),
    macroMode,
    minDepth: pickNumOrNull(minDepth),
    maxDepth: pickNumOrNull(maxDepth),
  };

  // 保留扩展字段（如 disable_when 等），便于无损往返
  if (Object.keys(rest).length > 0) {
    clean.other = rest;
  }

  return clean;
}

/**
 * 整卡与独立 JSON 共用的出口。PNG、JSON 和旧仓库中可能已经是原生对象。
 */
export function regexScriptCleanToNative(clean: unknown): AnyRecord {
  if (!isRecord(clean)) {
    return {};
  }

  if (hasNativeFields(clean)) {
    const { _filename, ...native } = clean;
    return native;
  }

  const {
    id, name, findRegex, replaceRegex, trimRegex, targets, enabled, view, runOnEdit,
    macroMode, minDepth, maxDepth, other, _filename, ...extra
  } = clean;
  const placement: number[] = [];
  for (const t of Array.isArray(targets) ? targets : []) {
    const num = typeof t === "number" ? t : TARGET_TO_PLACEMENT_NUM[t];
    if (typeof num === "number") placement.push(num);
  }

  const views = pickStrArr(view);
  const substituteRegex = typeof macroMode === "number"
    ? macroMode
    : MACRO_TO_SUBSTITUTE_NUM[pickStr(macroMode)] ?? 0;

  // 严格按酒馆原生字段顺序构建：
  //   id, scriptName, findRegex, replaceString, trimStrings, placement,
  //   disabled, markdownOnly, promptOnly, runOnEdit,
  //   substituteRegex, minDepth, maxDepth, ...other
  const native: AnyRecord = {
    id: pickStr(id),
    scriptName: pickStr(name),
    findRegex: pickStr(findRegex),
    replaceString: pickStr(replaceRegex),
    trimStrings: pickStrArr(trimRegex),
    placement,
    disabled: enabled === false,
    markdownOnly: views.includes("user"),
    promptOnly: views.includes("model"),
    runOnEdit: pickBool(runOnEdit, true),
    substituteRegex,
    minDepth: pickNumOrNull(minDepth),
    maxDepth: pickNumOrNull(maxDepth),
    ...extra,
    ...(isRecord(other) ? other : {}),
  };

  delete native._filename;
  return native;
}

/**
 * 转换 extensions 内的整个 regex_scripts 数组 native → clean。
 * 若不存在或不是数组则原样返回。
 */
export function transformExtensionsRegexScriptsToClean(extensions: unknown): unknown {
  if (!isRecord(extensions)) return extensions;
  const list = extensions.regex_scripts;
  if (!Array.isArray(list)) return extensions;
  return {
    ...extensions,
    regex_scripts: list.map((item) => regexScriptNativeToClean(item)),
  };
}

/**
 * 转换 extensions 内的整个 regex_scripts 数组 clean → native。
 */
export function transformExtensionsRegexScriptsToNative(extensions: unknown): unknown {
  if (!isRecord(extensions)) return extensions;
  const list = extensions.regex_scripts;
  if (!Array.isArray(list)) return extensions;
  return {
    ...extensions,
    regex_scripts: list.map((item) => regexScriptCleanToNative(item)),
  };
}
