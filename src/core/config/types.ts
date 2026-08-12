export type FieldType = "string" | "array" | "dict" | "nested";

export interface FieldConfig {
  enabled: boolean;
  type: FieldType;
  filename?: string;
  file_pattern?: string;
  value_type?: string;
  /** 值类型的存储格式：yaml（默认）或 json。仅对 value_type 非 string 的字段生效 */
  storage_format?: "yaml" | "json";
  /** 覆盖默认的 fieldName 作为存储目录名 */
  directory?: string;
  /** 拆分 dict 条目的 content 字段为同 basename 的 .md 文件（world_book 条目用） */
  split_content_to_md?: boolean;
  /**
   * 拆分 dict 条目的 content 字段为同 basename 的 .js 文件（tavern_helper 脚本用）；
   * 文件夹元素（含 scripts 数组）递归拆分，嵌套脚本 content 写为
   * {父前缀}_{idx}_{name}.js 并在 YAML 中保留文件名引用
   */
  split_content_to_js?: boolean;
  fields?: Record<string, FieldConfig>;
}

export interface RepositorizeConfig {
  enabled: boolean;
  type: "nested";
  fields: Record<string, FieldConfig>;
}

export interface AppConfig {
  repositorize: RepositorizeConfig;
}
