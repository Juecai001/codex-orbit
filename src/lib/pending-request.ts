import type { PendingServerRequest } from "./types";

export type ElicitationField = {
  key: string;
  label: string;
  description: string;
  type: "string" | "number" | "integer" | "boolean" | "array";
  required: boolean;
  schema: Record<string, unknown>;
  options: Array<{ value: string; label: string }>;
};

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

/** Only render schemas that can be faithfully represented; never silently drop fields. */
export function elicitationFields(params: Record<string, unknown>): ElicitationField[] | null {
  const schema = record(params.requestedSchema);
  const properties = record(schema?.properties);
  if (!schema || schema.type !== "object" || !properties) return null;
  const required = Array.isArray(schema.required) ? schema.required : [];
  const fields: ElicitationField[] = [];
  for (const [key, value] of Object.entries(properties)) {
    const field = record(value);
    if (!field || !["string", "number", "integer", "boolean", "array"].includes(String(field.type))) return null;
    const choices = field.type === "array" ? record(field.items) : field;
    const options: ElicitationField["options"] = [];
    if (Array.isArray(choices?.enum)) {
      if (choices.enum.some(value => typeof value !== "string")) return null;
      choices.enum.forEach((value, index) => options.push({value, label: String(Array.isArray(choices.enumNames) ? choices.enumNames[index] ?? value : value)}));
    } else if (Array.isArray(choices?.oneOf) || Array.isArray(choices?.anyOf)) {
      for (const option of (choices?.oneOf ?? choices?.anyOf) as unknown[]) {
        const entry = record(option);
        if (!entry || typeof entry.const !== "string") return null;
        options.push({value: entry.const, label: String(entry.title ?? entry.const)});
      }
    }
    if (field.type === "array" && !options.length) return null;
    fields.push({key, label: String(field.title ?? key), description: String(field.description ?? ""),
      type: field.type as ElicitationField["type"], required: required.includes(key), schema: field, options});
  }
  if (required.some(key => typeof key !== "string" || !Object.hasOwn(properties, key))) return null;
  return fields;
}

/** Defaults are visible in the form but are never sent before an explicit submit. */
export function initialElicitationValues(fields: ElicitationField[]): Record<string, unknown> {
  return Object.fromEntries(fields.filter(field => Object.hasOwn(field.schema, "default"))
    .map(field => [field.key, field.schema.default]));
}

export function elicitationContent(fields: ElicitationField[], values: Record<string, unknown>): Record<string, unknown> {
  const content: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.key];
    if (value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length)) {
      if (field.required) throw new Error(`请填写“${field.label}”`);
      continue;
    }
    let parsed: unknown = value;
    if (field.type === "number" || field.type === "integer") {
      parsed = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(parsed) || (field.type === "integer" && !Number.isInteger(parsed))) throw new Error(`“${field.label}”需要有效${field.type === "integer" ? "整数" : "数字"}`);
      if ((typeof field.schema.minimum === "number" && Number(parsed) < field.schema.minimum) ||
          (typeof field.schema.maximum === "number" && Number(parsed) > field.schema.maximum)) throw new Error(`“${field.label}”超出允许范围`);
    } else if (field.type === "boolean") {
      if (value === "true") parsed = true;
      else if (value === "false") parsed = false;
      else if (typeof value !== "boolean") throw new Error(`请选择“${field.label}”`);
    } else if (field.type === "array") {
      if (!Array.isArray(value) || value.some(entry => !field.options.some(option => option.value === entry))) throw new Error(`“${field.label}”包含无效选项`);
      parsed = [...new Set(value)];
      if ((typeof field.schema.minItems === "number" && (parsed as unknown[]).length < field.schema.minItems) ||
          (typeof field.schema.maxItems === "number" && (parsed as unknown[]).length > field.schema.maxItems)) throw new Error(`请检查“${field.label}”的选择数量`);
    } else {
      if (typeof value !== "string") throw new Error(`“${field.label}”需要文本`);
      if (field.options.length && !field.options.some(option => option.value === value)) throw new Error(`请选择“${field.label}”中的有效选项`);
      if ((typeof field.schema.minLength === "number" && value.length < field.schema.minLength) ||
          (typeof field.schema.maxLength === "number" && value.length > field.schema.maxLength)) throw new Error(`请检查“${field.label}”的文本长度`);
    }
    Object.defineProperty(content, field.key, {value: parsed, enumerable: true});
  }
  return content;
}

export function elicitationResult(action: "accept" | "decline" | "cancel", content: Record<string, unknown> | null = null) {
  return {action, content: action === "accept" ? content : null, _meta: null};
}

/** External approval links must be inert for non-HTTP(S) schemes. */
export function elicitationUrl(params: Record<string, unknown>): string | null {
  if (params.mode !== "url" || typeof params.url !== "string") return null;
  try {
    const url = new URL(params.url);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

export function requestDescription(request: PendingServerRequest): string {
  return String(request.params.message ?? request.params.reason ?? request.params.description ?? "此请求需要你确认后才能继续。");
}

export function parseRawRequestResponse(text: string): Record<string, unknown> {
  if (!text.trim()) throw new Error("请先填写 JSON 响应");
  const result = record(JSON.parse(text));
  if (!result) throw new Error("响应应为 JSON 对象");
  return result;
}
