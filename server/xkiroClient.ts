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

  const builtinItem: ModelCatalogItem = {
    id: BUILTIN_MODEL_ID,
    label: "Clint Core",
    provider: "built-in",
    ownedBy: "core",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: hasGeminiKey,
    description: "Multimodal penuh (gambar, PDF, audio, video) dan penalaran cepat",
  };

  const models = [builtinItem, ...featuredItems];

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
      parameters: t.parameters,
    },
  }));
}

/**
 * Helper to split inline <think>...</think> blocks cleanly across streaming chunks.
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
          const safeLen = Math.max(0, this.buffer.length - 6);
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
          const safeLen = Math.max(0, this.buffer.length - 7);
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
