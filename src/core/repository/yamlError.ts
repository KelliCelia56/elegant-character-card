import YAML, { YAMLParseError } from "yaml";

/**
 * 带文件上下文解析 YAML 文本。
 *
 * 解析失败时把 yaml 包抛出的 YAMLParseError（自带 1-based linePos）格式化为
 * `文件: <filePath>:<line>:<col> 解析失败: <message>`，便于用户直接定位仓库
 * 中具体哪个文件、哪一行出错；缺少 linePos 时退化为只带文件路径。
 *
 * @param content YAML 文本内容
 * @param filePath 该内容对应的文件路径（用于错误定位，通常是绝对路径）
 * @returns 解析出的 YAML 值（可能是 null/标量/对象等）
 */
export function parseYamlWithContext(content: string, filePath: string): unknown {
  try {
    return YAML.parse(content);
  } catch (error) {
    if (error instanceof YAMLParseError && error.linePos && error.linePos.length > 0) {
      const { line, col } = error.linePos[0];
      throw new Error(`文件: ${filePath}:${line}:${col} 解析失败: ${error.message}`);
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`文件: ${filePath} 解析失败: ${message}`);
  }
}
