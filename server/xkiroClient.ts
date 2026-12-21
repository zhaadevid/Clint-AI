export type UnifiedProviderId = "qwen" | "gemini" | "meta" | "deepseek" | "glm";

export interface ModelCatalogItem {
  id: string;
  label: string;
  provider: "built-in" | "xkiro" | "orcarouter";
  ownedBy: string;
  vision: boolean;
  tools: boolean;
  reasoning: boolean;
  webSearch: boolean;
  featured: boolean;
  requiresKey: boolean;
  available: boolean;
  locked?: boolean;
  description: string;
}

export interface CandidateRoute {
  backend: "gemini" | "xkiro" | "orcarouter";
  modelId: string;
  providerGroup: UnifiedProviderId;
}

export const XKIRO_CHAT_COMPLETIONS_URL = "https://xkiro.com/v1/chat/completions";
export const ORCAROUTER_CHAT_COMPLETIONS_URL =
  "https://api.orcarouter.ai/v1/chat/completions";

export const DEEPSEEK_MODEL_ID = "deepseek/deepseek-v4.1-flash-1214-free";
export const GLM_MODEL_ID = "z-ai/glm-5.3-flash-free";
export const META_MODEL_ID = "meta/muse-ember-1.1:free";

export const QWEN_MODEL_IDS = [
  "qwen/qwen3.8-omni-flash:free",
  "qwen/qwen3.8-max:free",
  "qwen/qwen3.8-max-preview:free",
  "qwen/qwen3.7-max:free",
  "qwen/qwen3.7-plus:free",
  "qwen/qwen3.7-flash:free",
  "qwen/qwen3.6-plus:free",
  "qwen/qwen3.6-max-preview:free",
  "qwen/qwen3.5-plus:free",
  "qwen/qwen3-coder-plus:free",
] as const;

export const BUILTIN_MODEL_ID = "gemini-3.5-flash-lite";
export const DEEP_REASONING_MODEL_ID = "gemini-4-hydrogen";
export const GEMINI_HELIUM_MODEL_ID = "gemini-helium";
export const GEMINI_HYDROGEN_MODEL_ID = "gemini-hydrogen";
export const GEMINI_36_FLASH_MODEL_ID = "gemini-3.6-flash";
export const GEMINI_35_FLASH_MODEL_ID = "gemini-3.5-flash";

export const BUILTIN_MODELS: Array<{
  id: string;
  label: string;
  upstreamModelId: string;
  description: string;
}> = [
  {
    id: GEMINI_HELIUM_MODEL_ID,
    label: "Gemini",
    upstreamModelId: "gemini-4-helium",
    description: "Gemini",
  },
  {
    id: GEMINI_HYDROGEN_MODEL_ID,
    label: "Gemini",
    upstreamModelId: DEEP_REASONING_MODEL_ID,
    description: "Gemini",
  },
  {
    id: DEEP_REASONING_MODEL_ID,
    label: "Gemini",
    upstreamModelId: DEEP_REASONING_MODEL_ID,
    description: "Gemini",
  },
  {
    id: GEMINI_36_FLASH_MODEL_ID,
    label: "Gemini",
    upstreamModelId: "gemini-3.6-flash",
    description: "Gemini",
  },
  {
    id: GEMINI_35_FLASH_MODEL_ID,
    label: "Gemini",
    upstreamModelId: "gemini-3.5-flash",
    description: "Gemini",
  },
  {
    id: BUILTIN_MODEL_ID,
    label: "Gemini",
    upstreamModelId: BUILTIN_MODEL_ID,
    description: "Gemini",
  },
];

export function isBuiltinGeminiModel(modelId: string): boolean {
  return BUILTIN_MODELS.some((m) => m.id === modelId || m.upstreamModelId === modelId);
}

export const FEATURED_CLINT_MODELS: Array<{
  id: string;
  label: string;
  description: string;
  vision: boolean;
  thinkingLevel: "minimal" | "low" | "medium" | "high";
}> = [
  {
    id: "qwen/qwen3.8-omni-flash:free",
    label: "Qwen",
    description: "Qwen",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: "qwen/qwen3.8-max:free",
    label: "Qwen",
    description: "Qwen",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: "qwen/qwen3.8-max-preview:free",
    label: "Qwen",
    description: "Qwen",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: "qwen/qwen3.7-max:free",
    label: "Qwen",
    description: "Qwen",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: "qwen/qwen3.7-plus:free",
    label: "Qwen",
    description: "Qwen",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: "qwen/qwen3.7-flash:free",
    label: "Qwen",
    description: "Qwen",
    vision: true,
    thinkingLevel: "medium",
  },
  {
    id: "qwen/qwen3.6-plus:free",
    label: "Qwen",
    description: "Qwen",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: "qwen/qwen3.6-max-preview:free",
    label: "Qwen",
    description: "Qwen",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: "qwen/qwen3.5-plus:free",
    label: "Qwen",
    description: "Qwen",
    vision: true,
    thinkingLevel: "medium",
  },
  {
    id: "qwen/qwen3-coder-plus:free",
    label: "Qwen",
    description: "Qwen",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: META_MODEL_ID,
    label: "Meta",
    description: "Meta",
    vision: true,
    thinkingLevel: "high",
  },
  {
    id: DEEPSEEK_MODEL_ID,
    label: "DeepSeek",
    description: "DeepSeek",
    vision: false,
    thinkingLevel: "high",
  },
  {
    id: GLM_MODEL_ID,
    label: "GLM",
    description: "GLM",
    vision: false,
    thinkingLevel: "high",
  },
];

export function getXkiroApiKey(): string | null {
  const key = process.env.XKIRO_API_KEY?.trim();
  if (!key || key === "MY_XKIRO_API_KEY") return null;
  return key;
}

export function getOrcaRouterApiKey(): string | null {
  const key = process.env.ORCAROUTER_API_KEY?.trim();
  if (!key || key === "MY_ORCAROUTER_API_KEY") return null;
  return key;
}

export function getOpenAiCompatEndpoint(backend: "xkiro" | "orcarouter"): {
  url: string;
  apiKey: string | null;
  label: string;
} {
  if (backend === "orcarouter") {
    return {
      url: ORCAROUTER_CHAT_COMPLETIONS_URL,
      apiKey: getOrcaRouterApiKey(),
      label: "orcarouter",
    };
  }
  return {
    url: XKIRO_CHAT_COMPLETIONS_URL,
    apiKey: getXkiroApiKey(),
    label: "xkiro",
  };
}

export function isPremiumOnlyProvider(provider: UnifiedProviderId): boolean {
  return provider === "gemini" || provider === "deepseek" || provider === "glm";
}

export function getProviderDisplayName(modelIdOrProvider?: string): string {
  switch (resolveUnifiedProvider(modelIdOrProvider)) {
    case "gemini":
      return "Gemini";
    case "meta":
      return "Meta";
    case "deepseek":
      return "DeepSeek";
    case "glm":
      return "GLM";
    case "qwen":
    default:
      return "Qwen";
  }
}

export function getClintModelMeta(modelId: string) {
  return FEATURED_CLINT_MODELS.find((m) => m.id === modelId) || null;
}

interface XkiroModelCatalogEntry {
  id?: string;
  pricing?: {
    prompt?: string | number;
    completion?: string | number;
    request?: string | number;
  };
  free?: boolean;
  is_free?: boolean;
}

export function isFreeXkiroModelItem(item: XkiroModelCatalogEntry | string): boolean {
  const id = (typeof item === "string" ? item : item?.id || "").trim();
  if (!id || !/:free$/i.test(id)) return false;
  if (typeof item === "object" && item?.pricing) {
    const promptCost = Number(item.pricing.prompt ?? 0);
    const completionCost = Number(item.pricing.completion ?? 0);
    const requestCost = Number(item.pricing.request ?? 0);
    if (
      (Number.isFinite(promptCost) && promptCost > 0) ||
      (Number.isFinite(completionCost) && completionCost > 0) ||
      (Number.isFinite(requestCost) && requestCost > 0)
    ) {
      return false;
    }
  }
  return true;
}

export async function refreshXkiroModelCatalog(): Promise<void> {
  // Pinned exact model pools are configured statically per provider; do not mix external models.
  return Promise.resolve();
}

// Cooldown tracker for rate-limited / temporarily failing upstream models
const modelCooldownUntil = new Map<string, number>();

export function markModelRateLimited(
  modelId: string,
  cooldownMs = 90_000
): void {
  if (!modelId) return;
  modelCooldownUntil.set(modelId, Date.now() + cooldownMs);
}

export function clearModelCooldown(modelId: string): void {
  modelCooldownUntil.delete(modelId);
}

export function isModelCoolingDown(modelId: string): boolean {
  const until = modelCooldownUntil.get(modelId);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldownUntil.delete(modelId);
    return false;
  }
  return true;
}

export function isRateLimitOrTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return (
    /\b(429|500|502|503|504)\b/.test(msg) ||
    /rate[\s_-]*(?:limit|exceeded)|too many requests|quota|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand|overloaded|UPSTREAM_IDLE_TIMEOUT|UPSTREAM_MAX_TIMEOUT|ECONNRESET|ETIMEDOUT|fetch failed|network|XKIRO_NO_TOOL_CALLS|XKIRO_TOOL_VALIDATION_FALLBACK/i.test(
      msg
    )
  );
}

export function resolveUnifiedProvider(modelId?: string): UnifiedProviderId {
  const lower = (modelId || "").trim().toLowerCase();
  if (lower === "deepseek" || lower.includes("deepseek")) {
    return "deepseek";
  }
  if (lower === "glm" || lower.includes("glm") || lower.includes("z-ai/")) {
    return "glm";
  }
  if (
    lower === "gemini" ||
    lower.includes("gemini") ||
    lower.includes("hydrogen") ||
    lower.includes("helium")
  ) {
    return "gemini";
  }
  if (
    lower === "meta" ||
    lower.includes("meta") ||
    lower.includes("muse") ||
    lower.includes("llama")
  ) {
    return "meta";
  }
  if (lower === "qwen" || lower.includes("qwen")) {
    return "qwen";
  }
  return "qwen";
}

function uniqueStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (item && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function prioritizeHealthy<T extends { modelId: string }>(candidates: T[]): T[] {
  const healthy = candidates.filter((c) => !isModelCoolingDown(c.modelId));
  const cooling = candidates.filter((c) => isModelCoolingDown(c.modelId));
  return [...healthy, ...cooling];
}

export function getOrderedCandidatePlan(
  requestedModel: string | undefined,
  mode: "chat" | "task",
  hasGeminiKey: boolean,
  hasXkiroKey: boolean,
  allowGemini = true,
  hasOrcaRouterKey = false
): CandidateRoute[] {
  const provider = resolveUnifiedProvider(requestedModel);
  const effectiveHasGemini = allowGemini && hasGeminiKey;
  const effectiveHasOrcaRouter = allowGemini && hasOrcaRouterKey;

  const qwenOrderedIds =
    mode === "task"
      ? [
          "qwen/qwen3-coder-plus:free",
          "qwen/qwen3.8-max:free",
          "qwen/qwen3.8-max-preview:free",
          "qwen/qwen3.7-max:free",
          "qwen/qwen3.7-plus:free",
          "qwen/qwen3.8-omni-flash:free",
          "qwen/qwen3.7-flash:free",
          "qwen/qwen3.6-plus:free",
          "qwen/qwen3.6-max-preview:free",
          "qwen/qwen3.5-plus:free",
        ]
      : [
          "qwen/qwen3.8-omni-flash:free",
          "qwen/qwen3.8-max:free",
          "qwen/qwen3.8-max-preview:free",
          "qwen/qwen3.7-max:free",
          "qwen/qwen3.7-plus:free",
          "qwen/qwen3.7-flash:free",
          "qwen/qwen3.6-plus:free",
          "qwen/qwen3.6-max-preview:free",
          "qwen/qwen3.5-plus:free",
          "qwen/qwen3-coder-plus:free",
        ];

  const qwenPool = uniqueStrings([...qwenOrderedIds, ...QWEN_MODEL_IDS]).map(
    (id): CandidateRoute => ({
      backend: "xkiro",
      modelId: id,
      providerGroup: "qwen",
    })
  );

  const metaPool: CandidateRoute[] = [
    {
      backend: "xkiro",
      modelId: META_MODEL_ID,
      providerGroup: "meta",
    },
  ];

  const deepseekPool: CandidateRoute[] = [
    {
      backend: "orcarouter",
      modelId: DEEPSEEK_MODEL_ID,
      providerGroup: "deepseek",
    },
  ];

  const glmPool: CandidateRoute[] = [
    {
      backend: "orcarouter",
      modelId: GLM_MODEL_ID,
      providerGroup: "glm",
    },
  ];

  const explicitLower = (requestedModel || "").trim().toLowerCase();
  const buildGeminiIds = (): string[] => {
    if (explicitLower === GEMINI_HELIUM_MODEL_ID || explicitLower === "gemini-4-helium") {
      return ["gemini-4-helium", "gemini-helium", DEEP_REASONING_MODEL_ID, BUILTIN_MODEL_ID];
    }
    if (explicitLower === GEMINI_HYDROGEN_MODEL_ID || explicitLower === DEEP_REASONING_MODEL_ID) {
      return [DEEP_REASONING_MODEL_ID, "gemini-4-helium", BUILTIN_MODEL_ID];
    }
    if (explicitLower === GEMINI_36_FLASH_MODEL_ID) {
      return ["gemini-3.6-flash", "gemini-3.5-flash", BUILTIN_MODEL_ID, DEEP_REASONING_MODEL_ID];
    }
    if (explicitLower === GEMINI_35_FLASH_MODEL_ID) {
      return ["gemini-3.5-flash", BUILTIN_MODEL_ID, "gemini-3.6-flash", DEEP_REASONING_MODEL_ID];
    }
    if (explicitLower === BUILTIN_MODEL_ID) {
      return [BUILTIN_MODEL_ID, "gemini-3.5-flash", DEEP_REASONING_MODEL_ID];
    }
    return mode === "task"
      ? [
          DEEP_REASONING_MODEL_ID,
          "gemini-4-helium",
          "gemini-3.6-flash",
          BUILTIN_MODEL_ID,
        ]
      : [
          "gemini-3.6-flash",
          "gemini-3.5-flash",
          BUILTIN_MODEL_ID,
          DEEP_REASONING_MODEL_ID,
        ];
  };

  const geminiPool: CandidateRoute[] = uniqueStrings(buildGeminiIds()).map(
    (id): CandidateRoute => ({
      backend: "gemini",
      modelId: id,
      providerGroup: "gemini",
    })
  );

  // Strict provider isolation: never fall back across providers
  if (provider === "gemini") {
    return effectiveHasGemini ? prioritizeHealthy(geminiPool) : [];
  }
  if (provider === "meta") {
    return hasXkiroKey ? prioritizeHealthy(metaPool) : [];
  }
  if (provider === "deepseek") {
    return effectiveHasOrcaRouter ? deepseekPool : [];
  }
  if (provider === "glm") {
    return effectiveHasOrcaRouter ? glmPool : [];
  }
  return hasXkiroKey ? prioritizeHealthy(qwenPool) : [];
}

export function buildMergedModelCatalog(isPremium = false): {
  defaultModelId: string;
  models: ModelCatalogItem[];
} {
  const hasXkiroKey = Boolean(getXkiroApiKey());
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasOrcaRouterKey = Boolean(getOrcaRouterApiKey());
  const geminiAvailable = isPremium && hasGeminiKey;
  const orcaAvailable = isPremium && hasOrcaRouterKey;

  const models: ModelCatalogItem[] = [
    {
      id: "qwen",
      label: "Qwen",
      provider: "xkiro",
      ownedBy: "qwen",
      vision: true,
      tools: true,
      reasoning: true,
      webSearch: true,
      featured: true,
      requiresKey: false,
      available: hasXkiroKey,
      locked: false,
      description: "Qwen",
    },
    {
      id: "gemini",
      label: "Gemini",
      provider: "built-in",
      ownedBy: "google",
      vision: true,
      tools: true,
      reasoning: true,
      webSearch: true,
      featured: true,
      requiresKey: false,
      available: geminiAvailable,
      locked: !isPremium,
      description: "Gemini",
    },
    {
      id: "meta",
      label: "Meta",
      provider: "xkiro",
      ownedBy: "meta",
      vision: true,
      tools: true,
      reasoning: true,
      webSearch: true,
      featured: true,
      requiresKey: false,
      available: hasXkiroKey,
      locked: false,
      description: "Meta",
    },
    {
      id: "deepseek",
      label: "DeepSeek",
      provider: "orcarouter",
      ownedBy: "deepseek",
      vision: false,
      tools: true,
      reasoning: true,
      webSearch: true,
      featured: true,
      requiresKey: false,
      available: orcaAvailable,
      locked: !isPremium,
      description: "DeepSeek",
    },
    {
      id: "glm",
      label: "GLM",
      provider: "orcarouter",
      ownedBy: "glm",
      vision: false,
      tools: true,
      reasoning: true,
      webSearch: true,
      featured: true,
      requiresKey: false,
      available: orcaAvailable,
      locked: !isPremium,
      description: "GLM",
    },
  ];

  return {
    defaultModelId: isPremium && hasGeminiKey ? "gemini" : "qwen",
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
