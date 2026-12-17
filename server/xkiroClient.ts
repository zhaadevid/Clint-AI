export interface ModelCatalogItem {
  id: string;
  label: string;
  provider: "built-in" | "xkiro";
  ownedBy: string;
  vision: boolean;
  tools: boolean;
  reasoning: boolean;
  webSearch: boolean;
  featured: boolean;
  requiresKey: boolean;
  available: boolean;
  description: string;
}

export const BUILTIN_MODEL_ID = "gemini-3.5-flash-lite";
export const DEEP_REASONING_MODEL_ID = "gemini-4-hydrogen";

export const BUILTIN_MODELS: Array<{
  id: string;
  label: string;
  description: string;
}> = [
  {
    id: BUILTIN_MODEL_ID,
    label: "Clint Core",
    description: "Multimodal penuh (gambar, PDF, audio, video) dan respons cepat",
  },
  {
    id: DEEP_REASONING_MODEL_ID,
    label: "Clint 4 Hydrogen",
    description: "Penalaran mendalam, coding kompleks, dan orkestrasi agen otonom",
  },
];

export function isBuiltinGeminiModel(modelId: string): boolean {
  return BUILTIN_MODELS.some((m) => m.id === modelId);
}

export const FEATURED_CLINT_MODELS: Array<{
  id: string;
  label: string;
  description: string;
  vision: boolean;
  thinkingLevel: "minimal" | "low" | "medium" | "high";
}> = [
  {
    id: "qwen/qwen3.8-max:free",
    label: "Clint 3.8 Max",
    description: "Penalaran kompleks, visi, dan analisis mendalam",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: "qwen/qwen3.7-max:free",
    label: "Clint 3.7 Soul",
    description: "Penulisan reflektif, logika kuat, dan sintesis terstruktur",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: "qwen/qwen3.7-plus:free",
    label: "Clint 3.7 Chart",
    description: "Analisis data, diagram, dokumen visual, dan tabel",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: "qwen/qwen3.7-flash:free",
    label: "Clint 3.6 Flash",
    description: "Respons cepat dengan dukungan multimodal dan tool",
    vision: true,
    thinkingLevel: "medium",
  },
  {
    id: "qwen/qwen3-coder-plus:free",
    label: "Clint 3 Coder",
    description: "Spesialis pemrograman penuh, arsitektur, dan debugging",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: "meta/muse-ember-1.1:free",
    label: "Clint 1.1 Omni",
    description: "Model serbaguna konteks panjang dan reasoning aktif",
    vision: true,
    thinkingLevel: "high",
  },
];

export function getXkiroApiKey(): string | null {
  const key = process.env.XKIRO_API_KEY?.trim();
  if (!key || key === "MY_XKIRO_API_KEY") return null;
  return key;
}

export function getClintModelMeta(modelId: string) {
  return FEATURED_CLINT_MODELS.find((m) => m.id === modelId) || null;
}

export function buildMergedModelCatalog(): {
  defaultModelId: string;
  hasXkiroKey: boolean;
  models: ModelCatalogItem[];
} {
  const hasXkiroKey = Boolean(getXkiroApiKey());
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());

  const featuredItems: ModelCatalogItem[] = FEATURED_CLINT_MODELS.map((f) => ({
    id: f.id,
    label: f.label,
    provider: "xkiro",
    ownedBy: f.id.split("/")[0] || "clint",
    vision: f.vision,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: hasXkiroKey || hasGeminiKey,
    description: f.description,
  }));

  const builtinItems: ModelCatalogItem[] = BUILTIN_MODELS.map((b) => ({
    id: b.id,
    label: b.label,
    provider: "built-in",
    ownedBy: "core",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: hasGeminiKey,
    description: b.description,
  }));

  const models = [...builtinItems, ...featuredItems];

  return {
    defaultModelId: BUILTIN_MODEL_ID,
    hasXkiroKey,
    models,
  };
}

export interface OpenAiToolSchema {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

function describeSchemaCompact(node: Record<string, unknown>): string {
  const type = String(node.type || "any");
  if (type === "array" && node.items && typeof node.items === "object") {
    const items = node.items as Record<string, unknown>;
    if (items.type === "object" && items.properties && typeof items.properties === "object") {
      const propKeys = Object.keys(items.properties as Record<string, unknown>);
      return `JSON array of objects with keys [${propKeys.join(", ")}]`;
    }
    return `JSON array of ${String(items.type || "string")}`;
  }
  if (type === "object") {
    return "JSON object";
  }
  return type;
}

function sanitizeSchemaForXkiro(node: unknown, insideProperties = false): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => sanitizeSchemaForXkiro(item, false));
  }
  if (!node || typeof node !== "object") {
    return node;
  }

  const record = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const enumVals = Array.isArray(record.enum) ? record.enum : null;
  const origType = typeof record.type === "string" ? record.type : "";

  for (const [key, value] of Object.entries(record)) {
    if (key === "enum") continue;
    if (key === "properties" && value && typeof value === "object") {
      const mappedProps: Record<string, unknown> = {};
      for (const [propKey, propSchema] of Object.entries(
        value as Record<string, unknown>
      )) {
        mappedProps[propKey] = sanitizeSchemaForXkiro(propSchema, true);
      }
      out.properties = mappedProps;
      continue;
    }
    if (
      insideProperties &&
      (origType === "array" || origType === "object") &&
      (key === "items" || key === "additionalProperties")
    ) {
      continue;
    }
    out[key] = sanitizeSchemaForXkiro(value, false);
  }

  if (insideProperties && origType && origType !== "string") {
    const formatNote =
      origType === "array"
        ? `Return as a valid ${describeSchemaCompact(record)} string (e.g. [...]).`
        : origType === "object"
          ? "Return as a valid JSON object string (e.g. {...})."
          : origType === "boolean"
            ? 'Return "true" or "false".'
            : `Return a ${origType} value.`;
    out.type = "string";
    const baseDesc = typeof out.description === "string" ? out.description.trim() : "";
    out.description = baseDesc ? `${baseDesc} (${formatNote})` : formatNote;
  }

  if (enumVals && enumVals.length > 0) {
    const formatted = enumVals.map((v) => JSON.stringify(v)).join(", ");
    const baseDesc = typeof out.description === "string" ? out.description.trim() : "";
    out.description = baseDesc
      ? `${baseDesc} (Allowed values: ${formatted})`
      : `Allowed values: ${formatted}`;
  }

  return out;
}

export function toOpenAiTools(
  chatTools: Array<{
    type: "function";
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  }>
): OpenAiToolSchema[] {
  return chatTools.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: sanitizeSchemaForXkiro(t.parameters, false) as Record<string, unknown>,
    },
  }));
}

function cleanToolString(val: string): string {
  return val
    .replace(/<value#[a-zA-Z0-9_-]+>\s*/gi, "")
    .replace(/<\/?value(?:#[a-zA-Z0-9_-]+)?>/gi, "")
    .replace(/<\/?arg_value>/gi, "")
    .trim();
}

function sanitizeToolValue(val: unknown): unknown {
  if (typeof val === "string") {
    return cleanToolString(val);
  }
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeToolValue(item));
  }
  if (val && typeof val === "object") {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      cleaned[cleanToolString(k)] = sanitizeToolValue(v);
    }
    return cleaned;
  }
  return val;
}

function tryParseJsonLenient(raw: string): unknown {
  let candidate = cleanToolString(raw);
  const fenceMatch = candidate.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    candidate = fenceMatch[1].trim();
  }
  try {
    return JSON.parse(candidate);
  } catch {
    // Strip trailing commas before ] or }
    const withoutTrailing = candidate.replace(/,\s*([}\]])/g, "$1");
    try {
      return JSON.parse(withoutTrailing);
    } catch {
      return undefined;
    }
  }
}

export function parseSanitizedToolArgs(rawArgs: string): Record<string, unknown> {
  if (!rawArgs || typeof rawArgs !== "string") return {};
  const cleanedRaw = cleanToolString(rawArgs);
  const parsed = tryParseJsonLenient(cleanedRaw);
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    return sanitizeToolValue(parsed) as Record<string, unknown>;
  }
  const firstBrace = cleanedRaw.indexOf("{");
  const lastBrace = cleanedRaw.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const sliced = tryParseJsonLenient(cleanedRaw.slice(firstBrace, lastBrace + 1));
    if (sliced && typeof sliced === "object" && !Array.isArray(sliced)) {
      return sanitizeToolValue(sliced) as Record<string, unknown>;
    }
  }
  return {};
}

export function isCompleteJsonObject(rawArgs: string): boolean {
  if (!rawArgs || typeof rawArgs !== "string") return false;
  const cleanedRaw = cleanToolString(rawArgs);
  const parsed = tryParseJsonLenient(cleanedRaw);
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    return true;
  }
  const firstBrace = cleanedRaw.indexOf("{");
  const lastBrace = cleanedRaw.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const sliced = tryParseJsonLenient(cleanedRaw.slice(firstBrace, lastBrace + 1));
    if (sliced && typeof sliced === "object" && !Array.isArray(sliced)) {
      return true;
    }
  }
  return false;
}

export function extractPartialJsonStringField(
  rawArgs: string,
  fieldName: string
): string | null {
  if (!rawArgs || !fieldName) return null;
  const escapedField = fieldName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`"${escapedField}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`);
  const match = rawArgs.match(re);
  if (!match) return null;
  try {
    const decoded = JSON.parse(`"${match[1]}"`);
    return typeof decoded === "string" ? cleanToolString(decoded) : null;
  } catch {
    return cleanToolString(match[1]);
  }
}

export function extractInlineToolCalls(
  text: string
): Array<{ id: string; name: string; rawArgs: string }> {
  if (!text || !text.includes("<tool_call>")) return [];
  const results: Array<{ id: string; name: string; rawArgs: string }> = [];
  const re = /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = re.exec(text)) !== null) {
    const parsed = tryParseJsonLenient(match[1]);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
    const rec = parsed as Record<string, unknown>;
    const name = typeof rec.name === "string" ? cleanToolString(rec.name) : "";
    if (!name) continue;
    const rawArgs =
      typeof rec.arguments === "string"
        ? rec.arguments
        : rec.arguments && typeof rec.arguments === "object"
          ? JSON.stringify(rec.arguments)
          : "{}";
    results.push({
      id: `call_inline_${idx++}_${Date.now()}`,
      name,
      rawArgs,
    });
  }
  return results;
}

export function parseStructuredArray<T = unknown>(val: unknown): T[] {
  if (Array.isArray(val)) {
    return val as T[];
  }
  if (typeof val === "string") {
    const cleaned = cleanToolString(val);
    if (!cleaned) return [];
    const parsed = tryParseJsonLenient(cleaned);
    if (Array.isArray(parsed)) {
      return sanitizeToolValue(parsed) as T[];
    }
    const firstBracket = cleaned.indexOf("[");
    const lastBracket = cleaned.lastIndexOf("]");
    if (firstBracket >= 0 && lastBracket > firstBracket) {
      const sliced = tryParseJsonLenient(cleaned.slice(firstBracket, lastBracket + 1));
      if (Array.isArray(sliced)) {
        return sanitizeToolValue(sliced) as T[];
      }
    }
    // Fallback for newline/bullet-separated string lists
    if (cleaned.includes("\n")) {
      const lines = cleaned
        .split("\n")
        .map((l) => l.replace(/^[-*\d.)\s]+/, "").trim())
        .filter(Boolean);
      if (lines.length > 0) return lines as unknown as T[];
    }
    return [cleaned] as unknown as T[];
  }
  return [];
}

export function parseBooleanArg(val: unknown, fallback = false): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const cleaned = cleanToolString(val).toLowerCase();
    if (cleaned === "true" || cleaned === "1" || cleaned === "yes" || cleaned === "ya") {
      return true;
    }
    if (cleaned === "false" || cleaned === "0" || cleaned === "no" || cleaned === "tidak") {
      return false;
    }
  }
  if (typeof val === "number") return val !== 0;
  return fallback;
}

export function normalizeEnumValue<T extends string>(
  raw: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  if (typeof raw !== "string") return fallback;
  const cleaned = cleanToolString(raw).toLowerCase();
  const exact = allowed.find((opt) => opt.toLowerCase() === cleaned);
  if (exact) return exact;
  const partial = allowed.find((opt) => cleaned.includes(opt.toLowerCase()));
  return partial ?? fallback;
}

function getPartialTagHoldback(buf: string, tag: string): number {
  const lastLt = buf.lastIndexOf("<");
  if (lastLt === -1) return 0;
  const tail = buf.slice(lastLt);
  return tag.startsWith(tail) ? tail.length : 0;
}

/**
 * Helper to split inline <think>...</think> blocks cleanly across streaming chunks
 * without delaying or truncating ordinary trailing text when no partial tag is present.
 */
export class ThinkTagSplitter {
  private buffer = "";
  private insideThink = false;

  push(chunk: string): { text: string; thought: string } {
    this.buffer += chunk;
    let outText = "";
    let outThought = "";

    while (this.buffer.length > 0) {
      if (!this.insideThink) {
        const openIdx = this.buffer.indexOf("<think>");
        if (openIdx === -1) {
          const holdback = getPartialTagHoldback(this.buffer, "<think>");
          const safeLen = this.buffer.length - holdback;
          if (safeLen > 0) {
            outText += this.buffer.slice(0, safeLen);
            this.buffer = this.buffer.slice(safeLen);
          }
          break;
        }
        outText += this.buffer.slice(0, openIdx);
        this.buffer = this.buffer.slice(openIdx + 7);
        this.insideThink = true;
      } else {
        const closeIdx = this.buffer.indexOf("</think>");
        if (closeIdx === -1) {
          const holdback = getPartialTagHoldback(this.buffer, "</think>");
          const safeLen = this.buffer.length - holdback;
          if (safeLen > 0) {
            outThought += this.buffer.slice(0, safeLen);
            this.buffer = this.buffer.slice(safeLen);
          }
          break;
        }
        outThought += this.buffer.slice(0, closeIdx);
        this.buffer = this.buffer.slice(closeIdx + 8);
        this.insideThink = false;
      }
    }

    return { text: outText, thought: outThought };
  }

  flush(): { text: string; thought: string } {
    const rem = this.buffer;
    this.buffer = "";
    if (!rem) return { text: "", thought: "" };
    if (this.insideThink) {
      this.insideThink = false;
      return { text: "", thought: rem };
    }
    return { text: rem, thought: "" };
  }
}

/**
 * Filters out upstream xKiro proxy "Could not execute tool(s):" messages anywhere in a streamed response
 * without delaying normal streaming chunks.
 */
export class UpstreamToolErrorFilter {
  private lineBuf = "";
  public sawToolError = false;
  public suppressedErrorText = "";

  push(chunk: string): string {
    if (!chunk) return "";
    if (this.sawToolError) {
      this.suppressedErrorText += chunk;
      return "";
    }
    this.lineBuf += chunk;
    let output = "";
    const sigs = ["⚠️ Could not execute tool(s):", "Could not execute tool(s):"];

    while (this.lineBuf.length > 0) {
      const nlIdx = this.lineBuf.indexOf("\n");
      if (nlIdx >= 0) {
        const line = this.lineBuf.slice(0, nlIdx + 1);
        const trimmed = line.trimStart();
        if (sigs.some((s) => trimmed.startsWith(s))) {
          this.sawToolError = true;
          this.suppressedErrorText += this.lineBuf;
          this.lineBuf = "";
          return output;
        }
        output += line;
        this.lineBuf = this.lineBuf.slice(nlIdx + 1);
      } else {
        const trimmed = this.lineBuf.trimStart();
        if (sigs.some((s) => trimmed.startsWith(s))) {
          this.sawToolError = true;
          this.suppressedErrorText += this.lineBuf;
          this.lineBuf = "";
          return output;
        }
        const maybePrefix =
          trimmed.length === 0 || sigs.some((s) => s.startsWith(trimmed));
        if (maybePrefix) {
          break;
        }
        output += this.lineBuf;
        this.lineBuf = "";
      }
    }
    return output;
  }

  flush(): string {
    if (this.sawToolError) {
      this.lineBuf = "";
      return "";
    }
    const rem = this.lineBuf;
    this.lineBuf = "";
    const trimmed = rem.trimStart();
    if (
      trimmed.startsWith("⚠️ Could not execute tool(s):") ||
      trimmed.startsWith("Could not execute tool(s):")
    ) {
      this.sawToolError = true;
      this.suppressedErrorText += rem;
      return "";
    }
    return rem;
  }
}
