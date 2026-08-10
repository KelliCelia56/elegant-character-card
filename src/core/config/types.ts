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
  split_content_to_md?: boolean;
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
