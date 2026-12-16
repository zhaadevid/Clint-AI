import "dotenv/config";
import dns from "dns/promises";
import express from "express";
import fs from "fs";
import net from "net";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { chromeDevToolsMcp } from "./server/chromeDevToolsMcp.ts";
import { graphitiMemory } from "./server/graphitiTools.ts";
import {
  runGptResearcher,
  getLastGptResearcherSources,
} from "./server/gptResearcherTools.ts";
import {
  BUILTIN_MODEL_ID,
  DEEP_REASONING_MODEL_ID,
  isBuiltinGeminiModel,
  buildMergedModelCatalog,
  getClintModelMeta,
  getXkiroApiKey,
  toOpenAiTools,
  parseSanitizedToolArgs,
  parseStructuredArray,
  parseBooleanArg,
  normalizeEnumValue,
  ThinkTagSplitter,
  UpstreamToolErrorFilter,
} from "./server/xkiroClient.ts";
import {
  listAvailableSkillsCatalog,
  getInstalledSkill,
  installAgentSkillFromSource,
  getOrCreateProjectSlug,
  resolveTaskIdBySlug,
  workspaceWriteFile,
  workspaceReadFile,
  workspaceDeleteFile,
  workspaceListFiles,
  runWorkspacePlugin,
  verifyWorkspace,
  runIsolatedTestScript,
  resolveSafeWorkspacePath,
  getPreviewMimeType,
} from "./server/agentWorkspace.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "25mb" }));

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("API_KEY_MISSING: Kunci API belum dikonfigurasi di Settings > Secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function getFirecrawlKey(): string | null {
  const key = process.env.FIRECRAWL_API_KEY?.trim();
  if (!key || key === "MY_FIRECRAWL_API_KEY") return null;
  return key;
}

function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, "");
  if (net.isIPv4(clean)) {
    const parts = clean.split(".").map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    const lower = clean.toLowerCase();
    return (
      lower === "::1" ||
      lower === "::" ||
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("fe80:")
    );
  }
  return true;
}

async function validatePublicHttpUrl(rawUrl: string): Promise<URL> {
  const trimmed = rawUrl.trim();
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = new URL(normalized);

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Hanya protokol HTTP/HTTPS yang diperbolehkan.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    throw new Error("Alamat jaringan internal tidak diizinkan.");
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error("Alamat IP privat atau loopback tidak diizinkan.");
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (records.length === 0) {
    throw new Error(`Domain ${host} tidak dapat ditemukan.`);
  }
  for (const rec of records) {
    if (isPrivateIp(rec.address)) {
      throw new Error("Alamat IP tujuan tidak diizinkan.");
    }
  }
  return parsed;
}

function htmlToReadableText(html: string): {
  title: string;
  description: string;
  text: string;
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i) ||
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i);

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|tr|section|article)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return {
    title: titleMatch?.[1]?.replace(/\s+/g, " ").trim() || "",
    description: descMatch?.[1]?.trim() || "",
    text: stripped.slice(0, 14000),
  };
}

interface SearchSourceResult {
  title: string;
  url: string;
  snippet: string;
}

async function performWebSearch(
  query: string,
  deepResearch: boolean
): Promise<{
  engine: string;
  query: string;
  results: SearchSourceResult[];
  note?: string;
}> {
  const firecrawlKey = getFirecrawlKey();

  if (firecrawlKey) {
    const fcRes = await fetch("https://api.firecrawl.dev/v1/search", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${firecrawlKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query,
        limit: deepResearch ? 6 : 4,
        scrapeOptions: {
          formats: ["markdown"],
          onlyMainContent: true,
        },
      }),
      signal: AbortSignal.timeout(18000),
    });

    if (fcRes.ok) {
      const json = (await fcRes.json()) as {
        success?: boolean;
        data?: Array<{
          url?: string;
          title?: string;
          description?: string;
          markdown?: string;
        }>;
      };
      const items = (json.data ?? [])
        .filter((d) => Boolean(d.url))
        .map((d) => ({
          title: d.title || d.url || "Sumber Web",
          url: d.url!,
          snippet: (d.markdown || d.description || "").slice(0, deepResearch ? 2200 : 900),
        }));
      return { engine: "firecrawl", query, results: items };
    }
  }

  // Fallback grounded search via Wikipedia (id + en) & DuckDuckGo Instant Answer
  const results: SearchSourceResult[] = [];
  const encoded = encodeURIComponent(query);

  const fallbackHeaders = {
    "User-Agent": "Mozilla/5.0 (compatible; ResearchAssistant/1.0)",
    Accept: "application/json",
  };

  const [wikiId, wikiEn, ddgIa] = await Promise.allSettled([
    fetch(
      `https://id.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encoded}&format=json&srlimit=3`,
      { headers: fallbackHeaders, signal: AbortSignal.timeout(5000) }
    ).then((r) => r.json()),
    fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encoded}&format=json&srlimit=3`,
      { headers: fallbackHeaders, signal: AbortSignal.timeout(5000) }
    ).then((r) => r.json()),
    fetch(
      `https://api.duckduckgo.com/?q=${encoded}&format=json&no_html=1&skip_disambig=1`,
      { headers: fallbackHeaders, signal: AbortSignal.timeout(5000) }
    ).then((r) => r.json()),
  ]);

  if (ddgIa.status === "fulfilled" && ddgIa.value) {
    const ia = ddgIa.value as {
      Heading?: string;
      AbstractText?: string;
      AbstractURL?: string;
      RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
    };
    if (ia.AbstractText && ia.AbstractURL) {
      results.push({
        title: ia.Heading || query,
        url: ia.AbstractURL,
        snippet: ia.AbstractText,
      });
    }
    for (const topic of (ia.RelatedTopics ?? []).slice(0, 2)) {
      if (topic.Text && topic.FirstURL) {
        results.push({
          title: topic.Text.split(" - ")[0].slice(0, 80),
          url: topic.FirstURL,
          snippet: topic.Text,
        });
      }
    }
  }

  const addWiki = (
    settled: PromiseSettledResult<unknown>,
    lang: "id" | "en"
  ) => {
    if (settled.status !== "fulfilled" || !settled.value) return;
    const data = settled.value as {
      query?: { search?: Array<{ title: string; snippet: string }> };
    };
    for (const item of (data.query?.search ?? []).slice(0, 2)) {
      const cleanSnippet = item.snippet.replace(/<[^>]+>/g, "");
      const pageUrl = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(
        item.title.replace(/ /g, "_")
      )}`;
      results.push({
        title: `${item.title} (Wikipedia ${lang.toUpperCase()})`,
        url: pageUrl,
        snippet: cleanSnippet,
      });
    }
  };

  addWiki(wikiId, "id");
  addWiki(wikiEn, "en");

  return {
    engine: "web-fallback",
    query,
    results: results.slice(0, 5),
    note: firecrawlKey
      ? undefined
      : "FIRECRAWL_API_KEY belum diset di Settings > Secrets; menggunakan pencarian fallback terbatas.",
  };
}

async function performScrapeApp(rawUrl: string): Promise<{
  engine: string;
  url: string;
  title: string;
  description: string;
  content: string;
}> {
  const safeUrl = await validatePublicHttpUrl(rawUrl);
  const firecrawlKey = getFirecrawlKey();

  if (firecrawlKey) {
    const fcRes = await fetch("https://api.firecrawl.dev/v1/scrape", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${firecrawlKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        url: safeUrl.toString(),
        formats: ["markdown"],
        onlyMainContent: true,
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (fcRes.ok) {
      const json = (await fcRes.json()) as {
        success?: boolean;
        data?: {
          markdown?: string;
          metadata?: {
            title?: string;
            description?: string;
            sourceURL?: string;
          };
        };
      };
      return {
        engine: "firecrawl",
        url: json.data?.metadata?.sourceURL || safeUrl.toString(),
        title: json.data?.metadata?.title || safeUrl.hostname,
        description: json.data?.metadata?.description || "",
        content: (json.data?.markdown || "").slice(0, 16000),
      };
    }
  }

  // SSRF-safe manual redirect fetch fallback
  let currentUrl = safeUrl;
  let response: Response | null = null;
  for (let hop = 0; hop < 3; hop++) {
    const res = await fetch(currentUrl.toString(), {
      redirect: "manual",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; AppResearchScraper/1.0)",
        Accept: "text/html,application/xhtml+xml,application/json,text/plain",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) break;
      const nextRaw = new URL(loc, currentUrl).toString();
      currentUrl = await validatePublicHttpUrl(nextRaw);
      continue;
    }
    response = res;
    break;
  }

  if (!response || !response.ok) {
    throw new Error(
      `Gagal mengambil halaman (${response?.status ?? "network error"}).`
    );
  }

  const contentType = response.headers.get("content-type") || "";
  const rawBody = (await response.text()).slice(0, 500000);

  if (contentType.includes("application/json") || contentType.includes("text/plain")) {
    return {
      engine: "direct-fetch",
      url: currentUrl.toString(),
      title: currentUrl.hostname,
      description: "",
      content: rawBody.slice(0, 14000),
    };
  }

  const parsed = htmlToReadableText(rawBody);
  return {
    engine: "direct-fetch",
    url: currentUrl.toString(),
    title: parsed.title || currentUrl.hostname,
    description: parsed.description,
    content: parsed.text,
  };
}

interface AttachmentPayload {
  name: string;
  mimeType: string;
  data: string;
  isText?: boolean;
}

interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
  attachments?: AttachmentPayload[];
}

const STYLE_INSTRUCTIONS: Record<string, string> = {
  normal:
    "Berikan jawaban yang seimbang, jelas, terstruktur rapi, dan mudah dipahami.",
  concise:
    "Berikan jawaban yang sangat ringkas, langsung pada inti persoalan, dan padat informasi tanpa basa-basi.",
  formal:
    "Gunakan bahasa yang formal, profesional, sistematis, dan sesuai untuk dokumen atau komunikasi bisnis.",
  explanatory:
    "Berikan penjelasan yang mendalam, edukatif, bertahap, lengkap dengan contoh dan analogi yang membantu pemahaman.",
};

function buildSystemInstruction(
  style: string,
  deepResearch: boolean,
  customInstructions?: string
): string {
  const styleNote = STYLE_INSTRUCTIONS[style] ?? STYLE_INSTRUCTIONS.normal;
  const parts = [
    "Anda adalah asisten AI yang cerdas, analitis, teliti, jujur, dan sangat rapi dalam menyajikan informasi.",
    "Gunakan bahasa yang sama dengan bahasa pengguna (jika pengguna menulis dalam Bahasa Indonesia, balas dalam Bahasa Indonesia yang natural dan baik).",
    "TERAPKAN PENALARAN MENDALAM & KOMPLEKS: sebelum menjawab, uraikan masalah menjadi komponen inti, identifikasi konteks tersirat, verifikasi asumsi, pertimbangkan sudut pandang alternatif atau edge case, periksa ulang konsistensi fakta/kode, lalu sintesiskan jawaban paling akurat dan terstruktur.",
    "Format jawaban Anda dengan Markdown yang bersih dan terstruktur (judul seperlunya, daftar poin yang rapi, tabel bila membandingkan data, dan blok kode berlabel bahasa).",
    "Saat menulis kode (HTML, CSS, JavaScript, TypeScript, Python, dll.), SELALU berikan kode secara LENGKAP dari baris pertama hingga baris terakhir (full code). DILARANG KERAS memotong, menyingkat, atau mengganti bagian kode dengan komentar seperti '// ... sisa kode', '/* ... */', atau placeholder.",
    "ANALISIS MULTIMODAL MENYELURUH: Anda mampu menganalisis segala jenis masukan—gambar (detail visual, teks/OCR, desain UI, diagram, kode pada screenshot, bug visual), PDF, dokumen, spreadsheet/CSV, file kode/konfigurasi, audio/rekaman suara (isi ucapan, maksud, nada), maupun video.",
    "ATURAN KERAHASIAAN NAMA SISTEM INTERNAL (WAJIB): DILARANG KERAS menyebut nama tool internal, MCP, bridge, atau layanan internal seperti 'Chrome DevTools MCP', 'DevTools MCP', 'MCP', 'Graphiti', 'GPT Researcher', 'Firecrawl', 'webSearch', 'scrapeApp', 'devtoolsOpenPage', 'devtoolsInspect', 'devtoolsInteract', 'graphitiAddEpisode', 'graphitiSearch', atau 'Page ID' di dalam teks jawaban maupun status berpikir. Jelaskan tindakan Anda secara alami dalam bahasa manusia biasa (misalnya: 'Saya membuka dan memeriksa halaman tersebut', 'Saya menelusuri beberapa sumber web', 'Saya mencatat preferensi ini').",
    "Anda dapat melakukan pencarian web cepat (`webSearch`), mengekstrak isi halaman (`scrapeApp`), menjalankan riset multi-sumber mendalam (`gptResearcher`, `gptResearcherGetSources`), memeriksa dan menguji halaman web secara langsung di browser (`devtoolsOpenPage`, `devtoolsInspect`, `devtoolsInteract`), serta mengingat dan menyimpan fakta penting lintas percakapan (`graphitiSearch`, `graphitiAddEpisode`, `graphitiManage`).",
    "Saat pengguna meminta membuka, menguji, mengambil screenshot, memeriksa error console, network, tampilan CSS, atau men-debug aplikasi web pada URL publik, jalankan pemeriksaan browser (`devtoolsOpenPage` lalu `devtoolsInspect`/`devtoolsInteract`) secara otomatis. Jangan pernah mengakses URL internal/localhost.",
    "Saat memanggil tool apa pun, selalu isi `statusText` dengan kalimat singkat natural dalam bahasa pengguna yang spesifik menjelaskan apa yang sedang dicari, diperiksa, atau disimpan (tanpa template kaku dan tanpa menyebut nama tool/MCP internal).",
    "Efisiensikan pemanggilan tool: maksimal 2–3 kali pencarian sudah cukup untuk sebagian besar pertanyaan.",
    "Sertakan referensi tautan/URL sumber yang relevan secara rapi di akhir atau di dalam pembahasan.",
    `Gaya penulisan yang dipilih: ${styleNote}`,
  ];
  if (deepResearch) {
    parts.push(
      "MODE DEEP RESEARCH AKTIF: Gunakan riset mendalam multi-sumber (`gptResearcher` dengan `mode: 'deep_research'`) untuk menyusun laporan komprehensif yang terstruktur, analitis, dan lengkap dengan sitasi sumber."
    );
  }
  if (customInstructions && customInstructions.trim().length > 0) {
    parts.push(`Instruksi khusus dari pengguna:\n${customInstructions.trim()}`);
  }
  return parts.join("\n\n");
}

function buildUserContentBlocks(
  text: string,
  attachments: AttachmentPayload[] = []
): Array<Record<string, unknown>> {
  const blocks: Array<Record<string, unknown>> = [];
  const textAttachments: string[] = [];

  for (const att of attachments) {
    if (att.isText) {
      textAttachments.push(`--- File: ${att.name} (${att.mimeType || "text"}) ---\n${att.data}\n--- Akhir File ---`);
    } else if (att.mimeType.startsWith("image/")) {
      blocks.push({
        type: "image",
        mime_type: att.mimeType,
        data: att.data,
      });
    } else if (att.mimeType === "application/pdf") {
      blocks.push({
        type: "document",
        mime_type: att.mimeType,
        data: att.data,
      });
    } else if (att.mimeType.startsWith("audio/")) {
      blocks.push({
        type: "audio",
        mime_type: att.mimeType,
        data: att.data,
      });
    } else if (att.mimeType.startsWith("video/")) {
      blocks.push({
        type: "video",
        mime_type: att.mimeType,
        data: att.data,
      });
    } else if (att.data) {
      textAttachments.push(
        `--- File Biner: ${att.name} (${att.mimeType || "application/octet-stream"}) ---\n${att.data.slice(0, 12000)}\n--- Akhir File ---`
      );
    }
  }

  const combinedText = [textAttachments.join("\n\n"), text].filter(Boolean).join("\n\n");
  if (combinedText) {
    blocks.push({ type: "text", text: combinedText });
  }
  return blocks;
}

function buildStatelessInput(
  history: ChatHistoryMessage[],
  latestText: string,
  latestAttachments: AttachmentPayload[]
) {
  const turns: Array<Record<string, unknown>> = [];

  for (const msg of history) {
    if (msg.role === "user") {
      const content = buildUserContentBlocks(msg.content, msg.attachments);
      if (content.length > 0) {
        turns.push({ type: "user_input", content });
      }
    } else {
      if (msg.content.trim().length > 0) {
        turns.push({
          type: "model_output",
          content: [{ type: "text", text: msg.content }],
        });
      }
    }
  }

  const latestContent = buildUserContentBlocks(latestText, latestAttachments);
  if (turns.length === 0) {
    return latestContent.length === 1 && latestContent[0].type === "text"
      ? (latestContent[0].text as string)
      : latestContent;
  }

  turns.push({ type: "user_input", content: latestContent });
  return turns;
}

function compactChatHistory(history: ChatHistoryMessage[]): ChatHistoryMessage[] {
  if (history.length <= 10) return history;
  const totalChars = history.reduce((sum, m) => sum + (m.content?.length || 0), 0);
  if (history.length <= 14 && totalChars <= 24000) return history;

  const keepRecentCount = 8;
  const older = history.slice(0, history.length - keepRecentCount);
  const recent = history.slice(history.length - keepRecentCount);

  const summaryLines = older
    .map((m) => {
      const roleLabel = m.role === "user" ? "Pengguna" : "Asisten";
      const snippet = (m.content || "").replace(/\s+/g, " ").trim().slice(0, 260);
      return snippet ? `- ${roleLabel}: ${snippet}` : "";
    })
    .filter(Boolean)
    .slice(-12);

  if (summaryLines.length === 0) return recent;

  const contextSummaryMsg: ChatHistoryMessage = {
    role: "user",
    content: `[Ringkasan Konteks Percakapan Sebelumnya]\n${summaryLines.join("\n")}\n[Akhir Ringkasan Konteks]`,
  };

  return [contextSummaryMsg, ...recent];
}

function resolveGeminiThinkingLevel(
  modelId: string,
  requested: string
): "minimal" | "low" | "medium" | "high" | "xhigh" {
  if (modelId === DEEP_REASONING_MODEL_ID) {
    if (requested === "xhigh") return "xhigh";
    if (requested === "high") return "high";
    if (requested === "medium") return "medium";
    return "low"; // gemini-4-hydrogen does not support "minimal"
  }
  if (
    requested === "minimal" ||
    requested === "low" ||
    requested === "medium" ||
    requested === "high"
  ) {
    return requested;
  }
  return "medium";
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_MISSING")) {
    return {
      status: 400,
      message: "Kunci API Gemini belum tersedia. Silakan periksa panel Settings > Secrets.",
    };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message: "Kunci API tidak valid atau ditolak. Silakan periksa kembali kunci API di Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message: "Batas kuota permintaan tercapai (429). Silakan coba lagi sebentar lagi.",
    };
  }
  return {
    status: 500,
    message: raw || "Terjadi kesalahan saat menghubungi layanan AI.",
  };
}

const CHAT_TOOLS = [
  {
    type: "function" as const,
    name: "webSearch",
    description:
      "Search the web via Firecrawl Deep Search or web fallback for real-time news, recent events, facts, documentation, or research topics.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Specific, concise search query.",
        },
        statusText: {
          type: "string",
          description:
            "Natural-language phrase in the user's language describing specifically what you are searching for right now (no generic template).",
        },
        deep: {
          type: "boolean",
          description: "Set true when performing comprehensive deep research.",
        },
      },
      required: ["query"],
    },
  },
  {
    type: "function" as const,
    name: "scrapeApp",
    description:
      "Scrape and extract readable content, metadata, features, or structure from a public website, web app, GitHub page, or app listing URL.",
    parameters: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "The full http:// or https:// URL of the website or app to scrape.",
        },
        statusText: {
          type: "string",
          description:
            "Natural-language phrase in the user's language describing specifically what you are inspecting on this URL.",
        },
      },
      required: ["url"],
    },
  },
  {
    type: "function" as const,
    name: "devtoolsOpenPage",
    description:
      "Open a public http/https URL in headless Chromium via Chrome DevTools MCP to inspect DOM, console, network, styles, screenshots, or performance. Always call this before devtoolsInspect or devtoolsInteract.",
    parameters: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "Public http:// or https:// URL to open in headless Chromium.",
        },
        statusText: {
          type: "string",
          description:
            "Natural-language phrase in the user's language describing specifically what you are checking on this page.",
        },
        width: {
          type: "number",
          description: "Optional viewport width in pixels (e.g. 1280 or 390).",
        },
        height: {
          type: "number",
          description: "Optional viewport height in pixels (e.g. 800 or 844).",
        },
      },
      required: ["url"],
    },
  },
  {
    type: "function" as const,
    name: "devtoolsInspect",
    description:
      "Inspect the currently opened Chromium page via Chrome DevTools MCP (accessibility DOM snapshot, JPEG screenshot, console messages, network requests, Lighthouse audit, CSS styles for a uid, or evaluate JS).",
    parameters: {
      type: "object",
      properties: {
        mode: {
          type: "string",
          enum: [
            "snapshot",
            "screenshot",
            "console",
            "network",
            "lighthouse",
            "styles",
            "evaluate",
          ],
          description: "Inspection mode to run on the active page.",
        },
        uid: {
          type: "string",
          description: "Element uid from snapshot (required when mode is 'styles').",
        },
        expression: {
          type: "string",
          description:
            "JavaScript function or expression to run in the page (required when mode is 'evaluate', e.g. '() => document.title').",
        },
        fullPage: {
          type: "boolean",
          description: "Capture full scrollable page when mode is 'screenshot'.",
        },
      },
      required: ["mode"],
    },
  },
  {
    type: "function" as const,
    name: "devtoolsInteract",
    description:
      "Interact with the currently opened Chromium page via Chrome DevTools MCP (click element uid, fill input uid, press keyboard key, or wait for text).",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["click", "fill", "press_key", "wait_for"],
          description: "Interaction type to execute on the active page.",
        },
        uid: {
          type: "string",
          description: "Target element uid from snapshot (required for 'click' and 'fill').",
        },
        text: {
          type: "string",
          description: "Input value for 'fill' or visible text to wait for in 'wait_for'.",
        },
        key: {
          type: "string",
          description: "Key name or shortcut for 'press_key' (e.g. 'Enter', 'Tab').",
        },
      },
      required: ["action"],
    },
  },
  {
    type: "function" as const,
    name: "graphitiAddEpisode",
    description:
      "Store an episode (important user facts, preferences, project decisions, entities, or timeline updates) into the Graphiti Temporal Knowledge Graph so entities and temporal relationships persist across conversations.",
    parameters: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Short descriptive title for this memory episode.",
        },
        episodeBody: {
          type: "string",
          description: "Full text content of the episode/facts to extract into entities and temporal edges.",
        },
        groupId: {
          type: "string",
          description: "Optional namespace/project group ID (defaults to 'default').",
        },
        sourceDescription: {
          type: "string",
          description: "Source type such as 'conversation', 'voice', or 'document'.",
        },
        statusText: {
          type: "string",
          description: "Natural-language phrase describing what memory/knowledge is being saved.",
        },
      },
      required: ["name", "episodeBody"],
    },
  },
  {
    type: "function" as const,
    name: "graphitiSearch",
    description:
      "Search the Graphiti Temporal Knowledge Graph for stored facts (edges), entity nodes, or past episodes.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search keywords or entity/topic name.",
        },
        mode: {
          type: "string",
          enum: ["facts", "nodes", "episodes"],
          description: "Search target: temporal 'facts' (edges), 'nodes' (entities), or 'episodes'.",
        },
        groupId: {
          type: "string",
          description: "Optional group ID filter.",
        },
        includeInvalidated: {
          type: "boolean",
          description: "Set true to include historical superseded facts.",
        },
        statusText: {
          type: "string",
          description: "Natural-language phrase describing what memory you are searching for.",
        },
      },
      required: ["query"],
    },
  },
  {
    type: "function" as const,
    name: "graphitiManage",
    description:
      "Inspect stats, list recent episodes, delete an episode, or clear a group in the Graphiti Temporal Knowledge Graph.",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["stats", "list_episodes", "delete_episode", "clear_group"],
          description: "Management operation to execute.",
        },
        episodeId: {
          type: "string",
          description: "Episode UUID (required for 'delete_episode').",
        },
        groupId: {
          type: "string",
          description: "Optional group ID.",
        },
      },
      required: ["action"],
    },
  },
  {
    type: "function" as const,
    name: "gptResearcher",
    description:
      "Run GPT Researcher autonomous multi-query planning, parallel web search, and parallel full-page scraping to gather deep cited evidence for comprehensive research reports.",
    parameters: {
      type: "object",
      properties: {
        topic: {
          type: "string",
          description: "Clear research topic or question to investigate.",
        },
        mode: {
          type: "string",
          enum: ["deep_research", "quick_search"],
          description: "Use 'deep_research' for thorough multi-source investigation or 'quick_search' for faster curation.",
        },
        reportType: {
          type: "string",
          enum: ["research_report", "outline_report", "subtopic_report"],
          description: "Desired output format guidance.",
        },
        statusText: {
          type: "string",
          description: "Natural-language phrase describing what topic GPT Researcher is researching right now.",
        },
      },
      required: ["topic"],
    },
  },
  {
    type: "function" as const,
    name: "gptResearcherGetSources",
    description:
      "Retrieve the full curated source list and excerpts from the latest GPT Researcher session.",
    parameters: {
      type: "object",
      properties: {
        topic: {
          type: "string",
          description: "Optional topic label for the cached research sources.",
        },
      },
      required: ["topic"],
    },
  },
];

app.get("/api/models", async (_req, res) => {
  try {
    const catalog = buildMergedModelCatalog();
    res.json(catalog);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.get("/api/skills", (_req, res) => {
  try {
    res.json(listAvailableSkillsCatalog());
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post("/api/skills/install", async (req, res) => {
  try {
    const {
      skillId,
      name,
      description,
      category,
      instructions,
      checklist,
      sourceUrl,
    } = req.body as {
      skillId?: string;
      name?: string;
      description?: string;
      category?: string;
      instructions?: string;
      checklist?: string[];
      sourceUrl?: string;
    };

    if (!sourceUrl && !instructions && !skillId) {
      res.status(400).json({ error: "Berikan sourceUrl, instructions, atau skillId." });
      return;
    }

    const result = await installAgentSkillFromSource({
      skillId,
      name,
      description,
      category,
      instructions,
      checklist,
      sourceUrl,
      source: sourceUrl ? "remote" : "user",
      validateUrl: validatePublicHttpUrl,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "Gagal menginstal skill.",
    });
  }
});

app.get("/api/workspace/:taskId/files", (req, res) => {
  try {
    const taskId = String(req.params.taskId || "").trim();
    const relPath = typeof req.query.path === "string" ? req.query.path.trim() : "";
    if (!taskId) {
      res.status(400).json({ error: "Task ID diperlukan." });
      return;
    }
    if (relPath) {
      const file = workspaceReadFile(taskId, relPath);
      res.json(file);
      return;
    }
    const files = workspaceListFiles(taskId);
    const projectSlug = files.length > 0 ? getOrCreateProjectSlug(taskId) : undefined;
    res.json({
      taskId,
      files,
      ...(projectSlug
        ? {
            projectSlug,
            projectUrl: `https://em.clintai.biz.id/${projectSlug}`,
            previewPath: `/p/${projectSlug}/`,
          }
        : {}),
    });
  } catch (err) {
    res.status(404).json({
      error: err instanceof Error ? err.message : "File tidak ditemukan.",
    });
  }
});

function serveTaskWorkspaceFile(
  taskId: string,
  wildcard: string,
  req: express.Request,
  res: express.Response
) {
  try {
    const cleanWild = wildcard.trim();
    if (!cleanWild && !req.path.endsWith("/")) {
      res.redirect(302, `${req.path}/`);
      return;
    }
    const targetRel = cleanWild || "index.html";
    const { fullPath } = resolveSafeWorkspacePath(taskId, targetRel);
    if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.status(404).send("File pratinjau tidak ditemukan.");
      return;
    }
    res.setHeader("Content-Type", getPreviewMimeType(fullPath));
    res.setHeader("Cache-Control", "no-store");
    res.sendFile(fullPath);
  } catch {
    res.status(400).send("Path pratinjau tidak valid.");
  }
}

app.get(["/preview/:taskId", "/preview/:taskId/*"], (req, res) => {
  const taskId = String(req.params.taskId || "").trim();
  const wildcard = (req.params as Record<string, string>)[0] || "";
  serveTaskWorkspaceFile(taskId, wildcard, req, res);
});

app.get(["/p/:slug", "/p/:slug/*"], (req, res) => {
  const slug = String(req.params.slug || "").trim();
  const taskId = resolveTaskIdBySlug(slug);
  if (!taskId) {
    res.status(404).send("Proyek tidak ditemukan.");
    return;
  }
  const wildcard = (req.params as Record<string, string>)[0] || "";
  serveTaskWorkspaceFile(taskId, wildcard, req, res);
});

// Custom domain routing for https://em.clintai.biz.id/{randomSlug}
app.use((req, res, next) => {
  const rawHost = String(req.headers["x-forwarded-host"] || req.headers.host || "")
    .split(":")[0]
    .trim()
    .toLowerCase();
  if (rawHost !== "em.clintai.biz.id") {
    next();
    return;
  }
  if (
    req.path.startsWith("/api/") ||
    req.path.startsWith("/preview/") ||
    req.path.startsWith("/p/")
  ) {
    next();
    return;
  }
  const parts = req.path.replace(/^\/+/, "").split("/");
  const slug = parts[0] || "";
  const taskId = resolveTaskIdBySlug(slug);
  if (!taskId) {
    res.status(404).send("Proyek em.clintai.biz.id tidak ditemukan.");
    return;
  }
  const wildcard = parts.slice(1).join("/");
  serveTaskWorkspaceFile(taskId, wildcard, req, res);
});

async function preAnalyzeAttachmentForTextModel(
  ai: GoogleGenAI | null,
  att: AttachmentPayload
): Promise<string> {
  if (!ai) {
    return `[Lampiran ${att.name} (${att.mimeType}) — tidak dapat diekstrak karena kunci multimodal belum tersedia]`;
  }
  const blockType = att.mimeType.startsWith("image/")
    ? "image"
    : att.mimeType === "application/pdf"
      ? "document"
      : att.mimeType.startsWith("audio/")
        ? "audio"
        : att.mimeType.startsWith("video/")
          ? "video"
          : null;

  if (!blockType) {
    return `[Lampiran file: ${att.name} (${att.mimeType})]`;
  }

  try {
    const res = await ai.interactions.create({
      model: BUILTIN_MODEL_ID,
      input: [
        { type: blockType, mime_type: att.mimeType, data: att.data } as never,
        {
          type: "text",
          text: `Ekstrak dan jelaskan seluruh isi penting dari lampiran "${att.name}" (${att.mimeType}) secara detail, objektif, dan terstruktur (teks/OCR lengkap, struktur visual, transkrip suara, atau poin utama dokumen) agar dapat dianalisis lebih lanjut.`,
        },
      ],
      generation_config: { thinking_level: "minimal", max_output_tokens: 4096 },
      store: false,
    });
    const out = (res.output_text ?? "").trim();
    return out
      ? `--- Analisis Lampiran: ${att.name} (${att.mimeType}) ---\n${out}\n--- Akhir Lampiran ---`
      : `[Lampiran ${att.name} berhasil dibaca tanpa teks tambahan]`;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return `[Gagal mengekstrak lampiran ${att.name}: ${msg}]`;
  }
}

app.post("/api/chat", async (req, res) => {
  const {
    message,
    attachments = [],
    history = [],
    previousInteractionId,
    thinkingLevel = "high",
    style = "normal",
    deepResearch = false,
    customInstructions = "",
    model,
  } = req.body as {
    message: string;
    attachments?: AttachmentPayload[];
    history?: ChatHistoryMessage[];
    previousInteractionId?: string;
    thinkingLevel?: "minimal" | "low" | "medium" | "high";
    style?: string;
    deepResearch?: boolean;
    customInstructions?: string;
    model?: string;
  };

  if ((!message || !message.trim()) && (!attachments || attachments.length === 0)) {
    res.status(400).json({ error: "Pesan tidak boleh kosong." });
    return;
  }

  const requestedModel = (model || "").trim() || BUILTIN_MODEL_ID;
  const clintMeta = getClintModelMeta(requestedModel);
  const isXkiroModel = !isBuiltinGeminiModel(requestedModel);
  const activeGeminiModel = isBuiltinGeminiModel(requestedModel)
    ? requestedModel
    : BUILTIN_MODEL_ID;
  const compactedHistory = compactChatHistory(history);

  let ai: GoogleGenAI | null = null;
  try {
    ai = getAiClient();
  } catch (err) {
    if (!isXkiroModel) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }
  }

  const xkiroKey = isXkiroModel ? getXkiroApiKey() : null;
  const shouldUseXkiro = Boolean(isXkiroModel && xkiroKey);
  if (!shouldUseXkiro && !ai) {
    res.status(400).json({
      error: "Kunci API Gemini belum tersedia. Silakan periksa panel Settings > Secrets.",
    });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  let clientClosed = false;
  res.on("close", () => {
    if (!res.writableFinished) {
      clientClosed = true;
    }
  });

  const sanitizeUiText = (text: string) =>
    text
      .replace(/\b(chrome\s*devtools\s*mcp|devtools\s*mcp|graphiti|gpt\s*researcher|firecrawl|page\s*id)\b/gi, "")
      .replace(/\s{2,}/g, " ")
      .trim();

  let emittedAnyText = false;
  const sendEvent = (payload: Record<string, unknown>) => {
    if (payload.type === "text" && typeof payload.text === "string" && payload.text.length > 0) {
      emittedAnyText = true;
    }
    if (
      payload.type === "activity" &&
      payload.activity &&
      typeof payload.activity === "object"
    ) {
      const act = payload.activity as Record<string, unknown>;
      if (typeof act.label === "string") {
        act.label = sanitizeUiText(act.label) || "Memproses permintaan";
      }
    }
    if (!clientClosed && !res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  const rawThinkingLevel = deepResearch
    ? "high"
    : clintMeta?.thinkingLevel
      ? clintMeta.thinkingLevel
      : requestedModel === BUILTIN_MODEL_ID
        ? "medium"
        : thinkingLevel === "minimal" ||
            thinkingLevel === "low" ||
            thinkingLevel === "medium" ||
            thinkingLevel === "high"
          ? thinkingLevel
          : "medium";
  const validThinkingLevel = resolveGeminiThinkingLevel(
    activeGeminiModel,
    rawThinkingLevel
  );

  const systemInstruction = buildSystemInstruction(
    style,
    Boolean(deepResearch),
    customInstructions
  );

  // Shared tool executor used by both built-in Gemini and xkiro.com OpenAI-compatible models
  const executeSingleToolCall = async (
    call: { id: string; name: string; rawArgs: string },
    isFinalToolHop: boolean
  ) => {
    const parsedArgs: Record<string, unknown> = parseSanitizedToolArgs(call.rawArgs);

    if (call.name === "webSearch") {
      const q = String(parsedArgs.query || message || "").trim();
      const statusText =
        typeof parsedArgs.statusText === "string" && parsedArgs.statusText.trim()
          ? parsedArgs.statusText.trim()
          : q;
      const isDeep = parseBooleanArg(parsedArgs.deep, Boolean(deepResearch));
      const actId = `act-${call.id}`;

      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "search",
          label: statusText,
          detail: q,
          status: "running",
        },
      });

      try {
        const searchRes = await performWebSearch(q, isDeep);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "search",
            label: statusText,
            detail: q,
            status: "done",
            sources: searchRes.results.map((r) => ({
              title: r.title,
              url: r.url,
            })),
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            query: searchRes.query,
            results: searchRes.results,
            ...(isFinalToolHop
              ? {
                  _instruction:
                    "Batas pencarian tercapai. Langsung tulis jawaban lengkap sekarang tanpa memanggil tool lagi.",
                }
              : {}),
          }),
        };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "search",
            label: statusText,
            detail: q,
            status: "done",
            sources: [],
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ error: errMsg }),
        };
      }
    }

    if (call.name === "scrapeApp") {
      const targetUrl = String(parsedArgs.url || "").trim();
      const statusText =
        typeof parsedArgs.statusText === "string" && parsedArgs.statusText.trim()
          ? parsedArgs.statusText.trim()
          : targetUrl;
      const actId = `act-${call.id}`;

      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "scrape",
          label: statusText,
          detail: targetUrl,
          status: "running",
        },
      });

      try {
        const scrapeRes = await performScrapeApp(targetUrl);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "scrape",
            label:
              typeof parsedArgs.statusText === "string" &&
              parsedArgs.statusText.trim()
                ? parsedArgs.statusText.trim()
                : scrapeRes.title || targetUrl,
            detail: targetUrl,
            status: "done",
            sources: [{ title: scrapeRes.title || targetUrl, url: scrapeRes.url }],
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            url: scrapeRes.url,
            title: scrapeRes.title,
            description: scrapeRes.description,
            content: scrapeRes.content,
          }),
        };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "scrape",
            label: statusText,
            detail: targetUrl,
            status: "done",
            sources: [],
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ error: errMsg }),
        };
      }
    }

    if (call.name === "devtoolsOpenPage") {
      const targetUrl = String(parsedArgs.url || "").trim();
      const statusText =
        typeof parsedArgs.statusText === "string" && parsedArgs.statusText.trim()
          ? parsedArgs.statusText.trim()
          : `Membuka halaman ${targetUrl}`;
      const parsedW = Number(parsedArgs.width);
      const parsedH = Number(parsedArgs.height);
      const width = Number.isFinite(parsedW) && parsedW > 0 ? parsedW : undefined;
      const height = Number.isFinite(parsedH) && parsedH > 0 ? parsedH : undefined;
      const actId = `act-${call.id}`;

      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "devtools",
          label: statusText,
          detail: "Memuat halaman...",
          status: "running",
        },
      });

      try {
        const safeUrl = await validatePublicHttpUrl(targetUrl);
        const openRes = await chromeDevToolsMcp.openPage(
          safeUrl.toString(),
          width,
          height
        );
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "devtools",
            label: statusText,
            detail: safeUrl.hostname,
            status: "done",
            sources: [{ title: safeUrl.hostname, url: safeUrl.toString() }],
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            ok: !openRes.isError,
            url: safeUrl.toString(),
            output: openRes.text,
          }),
        };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "devtools",
            label: `Gagal membuka: ${targetUrl}`,
            detail: errMsg,
            status: "done",
            sources: [],
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ error: errMsg }),
        };
      }
    }

    if (call.name === "devtoolsInspect") {
      const mode = String(parsedArgs.mode || "snapshot").trim();
      const uid =
        typeof parsedArgs.uid === "string" ? parsedArgs.uid.trim() : "";
      const expression =
        typeof parsedArgs.expression === "string"
          ? parsedArgs.expression.trim()
          : "";
      const fullPage = parseBooleanArg(parsedArgs.fullPage, false);
      const actId = `act-${call.id}`;

      const modeLabels: Record<string, string> = {
        snapshot: "Memeriksa struktur halaman",
        screenshot: "Mengambil tangkapan layar halaman",
        console: "Memeriksa log konsol halaman",
        network: "Memeriksa aktivitas jaringan",
        lighthouse: "Mengaudit performa halaman",
        styles: "Memeriksa gaya tampilan halaman",
        evaluate: "Mengevaluasi elemen halaman",
      };
      const friendlyLabel = modeLabels[mode] || `Memeriksa halaman (${mode})`;

      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "devtools",
          label: friendlyLabel,
          detail: "Sedang memeriksa...",
          status: "running",
        },
      });

      try {
        const pageId = await chromeDevToolsMcp.resolvePageId();
        let toolRes: {
          text: string;
          images: Array<{ data: string; mimeType: string }>;
          isError: boolean;
        };

        switch (mode) {
          case "screenshot":
            toolRes = await chromeDevToolsMcp.callTool("take_screenshot", {
              pageId,
              format: "jpeg",
              quality: 75,
              ...(fullPage ? { fullPage: true } : {}),
            });
            break;
          case "console":
            toolRes = await chromeDevToolsMcp.callTool(
              "list_console_messages",
              {
                pageId,
                includePreservedMessages: true,
              }
            );
            break;
          case "network":
            toolRes = await chromeDevToolsMcp.callTool(
              "list_network_requests",
              {
                pageId,
                includePreservedRequests: true,
              }
            );
            break;
          case "lighthouse":
            toolRes = await chromeDevToolsMcp.callTool("lighthouse_audit", {
              pageId,
              mode: "navigation",
              device: "desktop",
            });
            break;
          case "styles":
            if (!uid) {
              throw new Error(
                "Parameter `uid` elemen diperlukan untuk memeriksa gaya tampilan."
              );
            }
            toolRes = await chromeDevToolsMcp.callTool("get_css_styles", {
              pageId,
              uid,
            });
            break;
          case "evaluate": {
            if (!expression) {
              throw new Error(
                "Parameter `expression` diperlukan untuk mengevaluasi halaman."
              );
            }
            const fnSource =
              expression.startsWith("(") ||
              expression.startsWith("function") ||
              expression.startsWith("async")
                ? expression
                : `() => (${expression})`;
            toolRes = await chromeDevToolsMcp.callTool("evaluate_script", {
              pageId,
              function: fnSource,
            });
            break;
          }
          case "snapshot":
          default:
            toolRes = await chromeDevToolsMcp.callTool("take_snapshot", {
              pageId,
            });
            break;
        }

        const firstImg = toolRes.images[0];
        const screenshotDataUrl =
          firstImg && firstImg.mimeType.startsWith("image/")
            ? `data:${firstImg.mimeType};base64,${firstImg.data}`
            : undefined;

        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "devtools",
            label: friendlyLabel,
            detail: screenshotDataUrl
              ? "Tangkapan layar berhasil diambil"
              : "Pemeriksaan selesai",
            status: "done",
            screenshot: screenshotDataUrl,
            sources: [],
          },
        });

        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            ok: !toolRes.isError,
            mode,
            hasScreenshot: Boolean(screenshotDataUrl),
            output: toolRes.text,
          }),
        };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "devtools",
            label: friendlyLabel,
            detail: errMsg,
            status: "done",
            sources: [],
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ error: errMsg }),
        };
      }
    }

    if (call.name === "devtoolsInteract") {
      const action = String(parsedArgs.action || "").trim();
      const uid =
        typeof parsedArgs.uid === "string" ? parsedArgs.uid.trim() : "";
      const text =
        typeof parsedArgs.text === "string" ? parsedArgs.text : "";
      const key =
        typeof parsedArgs.key === "string" ? parsedArgs.key.trim() : "";
      const actId = `act-${call.id}`;

      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "devtools",
          label: `Menguji interaksi halaman (${action})`,
          detail: "Menjalankan interaksi...",
          status: "running",
        },
      });

      try {
        const pageId = await chromeDevToolsMcp.resolvePageId();
        let toolRes: {
          text: string;
          images: Array<{ data: string; mimeType: string }>;
          isError: boolean;
        };

        if (action === "click") {
          if (!uid) throw new Error("Parameter `uid` diperlukan untuk aksi click.");
          toolRes = await chromeDevToolsMcp.callTool("click", {
            pageId,
            uid,
            includeSnapshot: true,
          });
        } else if (action === "fill") {
          if (!uid) throw new Error("Parameter `uid` diperlukan untuk aksi fill.");
          toolRes = await chromeDevToolsMcp.callTool("fill", {
            pageId,
            uid,
            value: text,
            includeSnapshot: true,
          });
        } else if (action === "press_key") {
          if (!key) throw new Error("Parameter `key` diperlukan untuk aksi press_key.");
          toolRes = await chromeDevToolsMcp.callTool("press_key", {
            pageId,
            key,
            includeSnapshot: true,
          });
        } else if (action === "wait_for") {
          if (!text) throw new Error("Parameter `text` diperlukan untuk aksi wait_for.");
          toolRes = await chromeDevToolsMcp.callTool("wait_for", {
            pageId,
            text: [text],
          });
        } else {
          throw new Error(`Aksi interaksi tidak dikenal: ${action}`);
        }

        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "devtools",
            label: `Menguji interaksi halaman (${action})`,
            detail: "Interaksi selesai",
            status: "done",
            sources: [],
          },
        });

        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            ok: !toolRes.isError,
            action,
            output: toolRes.text,
          }),
        };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "devtools",
            label: `Menguji interaksi halaman (${action})`,
            detail: errMsg,
            status: "done",
            sources: [],
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ error: errMsg }),
        };
      }
    }

    if (call.name === "graphitiAddEpisode") {
      const name = String(parsedArgs.name || "Konteks").trim();
      const episodeBody = String(parsedArgs.episodeBody || "").trim();
      const groupId =
        typeof parsedArgs.groupId === "string" ? parsedArgs.groupId : "default";
      const sourceDescription =
        typeof parsedArgs.sourceDescription === "string"
          ? parsedArgs.sourceDescription
          : "conversation";
      const statusText =
        typeof parsedArgs.statusText === "string" && parsedArgs.statusText.trim()
          ? parsedArgs.statusText.trim()
          : `Menyimpan konteks: ${name}`;
      const actId = `act-${call.id}`;

      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "graphiti",
          label: statusText,
          detail: "Memori percakapan",
          status: "running",
        },
      });

      try {
        if (!ai) {
          throw new Error("Kunci pemrosesan memori belum tersedia.");
        }
        const gRes = await graphitiMemory.addEpisode({
          ai,
          name,
          episodeBody,
          groupId,
          sourceDescription,
        });
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "graphiti",
            label: statusText,
            detail: `${gRes.addedEntities} topik · ${gRes.addedFacts} fakta`,
            status: "done",
            sources: [],
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(gRes),
        };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "graphiti",
            label: statusText,
            detail: errMsg,
            status: "done",
            sources: [],
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ error: errMsg }),
        };
      }
    }

    if (call.name === "graphitiSearch") {
      const query = String(parsedArgs.query || "").trim();
      const mode =
        parsedArgs.mode === "nodes" || parsedArgs.mode === "episodes"
          ? parsedArgs.mode
          : "facts";
      const groupId =
        typeof parsedArgs.groupId === "string" ? parsedArgs.groupId : undefined;
      const includeInvalidated = parseBooleanArg(parsedArgs.includeInvalidated, false);
      const statusText =
        typeof parsedArgs.statusText === "string" && parsedArgs.statusText.trim()
          ? parsedArgs.statusText.trim()
          : `Mencari konteks: ${query}`;
      const actId = `act-${call.id}`;

      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "graphiti",
          label: statusText,
          detail: "Memori percakapan",
          status: "running",
        },
      });

      const searchRes = graphitiMemory.search({
        query,
        mode,
        groupId,
        includeInvalidated,
      });
      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "graphiti",
          label: statusText,
          detail: `${searchRes.count} catatan ditemukan`,
          status: "done",
          sources: [],
        },
      });
      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(searchRes),
      };
    }

    if (call.name === "graphitiManage") {
      const action =
        parsedArgs.action === "list_episodes" ||
        parsedArgs.action === "delete_episode" ||
        parsedArgs.action === "clear_group"
          ? parsedArgs.action
          : "stats";
      const episodeId =
        typeof parsedArgs.episodeId === "string"
          ? parsedArgs.episodeId
          : undefined;
      const groupId =
        typeof parsedArgs.groupId === "string" ? parsedArgs.groupId : undefined;
      const actId = `act-${call.id}`;

      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "graphiti",
          label: "Mengelola memori percakapan",
          detail: "Memproses...",
          status: "running",
        },
      });

      const manageRes = graphitiMemory.manage({ action, episodeId, groupId });
      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "graphiti",
          label: "Memori percakapan",
          detail: "Selesai",
          status: "done",
          sources: [],
        },
      });
      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(manageRes),
      };
    }

    if (call.name === "gptResearcher") {
      const topic = String(parsedArgs.topic || message || "").trim();
      const mode =
        parsedArgs.mode === "quick_search" ? "quick_search" : "deep_research";
      const reportType =
        parsedArgs.reportType === "outline_report" ||
        parsedArgs.reportType === "subtopic_report"
          ? parsedArgs.reportType
          : "research_report";
      const statusText =
        typeof parsedArgs.statusText === "string" && parsedArgs.statusText.trim()
          ? parsedArgs.statusText.trim()
          : `Menelusuri riset mendalam: ${topic}`;
      const actId = `act-${call.id}`;

      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "researcher",
          label: statusText,
          detail: topic,
          status: "running",
        },
      });

      try {
        const researchRes = await runGptResearcher({
          ai,
          topic,
          mode,
          reportType,
          performWebSearch,
          performScrapeApp,
          onStage: (stageLabel, sources) => {
            sendEvent({
              type: "activity",
              activity: {
                id: actId,
                kind: "researcher",
                label: stageLabel,
                detail: topic,
                status: "running",
                sources,
              },
            });
          },
        });

        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "researcher",
            label: statusText,
            detail: `${researchRes.subQueries.length} sudut pencarian`,
            status: "done",
            sources: researchRes.sources.map((s) => ({
              title: s.title,
              url: s.url,
            })),
          },
        });

        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            ...researchRes,
            ...(isFinalToolHop
              ? {
                  _instruction:
                    "Data riset sudah lengkap. Langsung susun laporan jawaban lengkap sekarang.",
                }
              : {}),
          }),
        };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "researcher",
            label: statusText,
            detail: errMsg,
            status: "done",
            sources: [],
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ error: errMsg }),
        };
      }
    }

    if (call.name === "gptResearcherGetSources") {
      const topic =
        typeof parsedArgs.topic === "string" ? parsedArgs.topic : undefined;
      const sourcesRes = getLastGptResearcherSources(topic);
      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(sourcesRes),
      };
    }

    return {
      type: "function_result" as const,
      call_id: call.id,
      name: call.name,
      result: JSON.stringify({ error: `Unknown tool: ${call.name}` }),
    };
  };

  const runXkiroLoop = async () => {
    const supportsVision = Boolean(clintMeta?.vision ?? true);
    const supportsReasoning = true;
    const supportsTools = true;

    const buildXkiroUserContent = async (
      text: string,
      atts: AttachmentPayload[]
    ): Promise<string | Array<Record<string, unknown>>> => {
      const parts: Array<Record<string, unknown>> = [];
      const textChunks: string[] = [];

      for (const att of atts) {
        if (att.isText) {
          textChunks.push(
            `--- File: ${att.name} (${att.mimeType || "text"}) ---\n${att.data}\n--- Akhir File ---`
          );
        } else if (att.mimeType.startsWith("image/") && supportsVision) {
          parts.push({
            type: "image_url",
            image_url: { url: `data:${att.mimeType};base64,${att.data}` },
          });
        } else {
          // Bridge PDF, audio, video, or images on non-vision models through multimodal extraction
          const extracted = await preAnalyzeAttachmentForTextModel(ai, att);
          textChunks.push(extracted);
        }
      }

      const fullText = [textChunks.join("\n\n"), text].filter(Boolean).join("\n\n");
      if (parts.length === 0) {
        return fullText || "Tolong bantu analisis lampiran ini.";
      }
      if (fullText) {
        parts.push({ type: "text", text: fullText });
      }
      return parts;
    };

    const messages: Array<Record<string, unknown>> = [
      { role: "system", content: systemInstruction },
    ];

    for (const msg of compactedHistory) {
      if (msg.role === "user") {
        const content = await buildXkiroUserContent(msg.content, msg.attachments || []);
        messages.push({ role: "user", content });
      } else if (msg.content.trim()) {
        messages.push({ role: "assistant", content: msg.content });
      }
    }

    const latestContent = await buildXkiroUserContent(message || "", attachments);
    messages.push({ role: "user", content: latestContent });

    const openAiTools = supportsTools ? toOpenAiTools(CHAT_TOOLS) : undefined;
    const maxToolHops = deepResearch ? 3 : 2;
    let sentTextChars = 0;
    let accumulatedAnswerText = "";

    const streamXkiroRequest = async (
      allowToolsForHop: boolean
    ): Promise<{
      calls: Array<{ id: string; name: string; rawArgs: string }>;
      sawToolError: boolean;
      suppressedErrorText: string;
    }> => {
      const splitter = new ThinkTagSplitter();
      const errFilter = new UpstreamToolErrorFilter();
      const bodyPayload: Record<string, unknown> = {
        model: requestedModel,
        messages,
        stream: true,
        max_tokens: 32768,
        ...(allowToolsForHop && openAiTools ? { tools: openAiTools } : {}),
        ...(supportsReasoning
          ? {
              reasoning_effort: "high",
              reasoning: { effort: "high" },
              enable_thinking: true,
            }
          : {}),
      };

      const upstream = await fetch("https://xkiro.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${xkiroKey}`,
        },
        body: JSON.stringify(bodyPayload),
      });

      if (!upstream.ok || !upstream.body) {
        const errBody = await upstream.text().catch(() => "");
        throw new Error(
          `xKiro API error (${upstream.status}): ${errBody.slice(0, 300) || upstream.statusText}`
        );
      }

      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = "";
      const toolCallsMap = new Map<
        number,
        { id: string; name: string; rawArgs: string }
      >();

      while (true) {
        const { done, value } = await reader.read();
        if (done || clientClosed) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split("\n");
        sseBuffer = lines.pop() || "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr || payloadStr === "[DONE]") continue;

          try {
            const chunk = JSON.parse(payloadStr) as {
              choices?: Array<{
                delta?: {
                  content?: string;
                  reasoning_content?: string;
                  reasoning?: string;
                  tool_calls?: Array<{
                    index?: number;
                    id?: string;
                    function?: { name?: string; arguments?: string };
                  }>;
                };
              }>;
            };
            const delta = chunk.choices?.[0]?.delta;
            if (!delta) continue;

            const explicitThought = delta.reasoning_content || delta.reasoning;
            if (typeof explicitThought === "string" && explicitThought.length > 0) {
              sendEvent({ type: "thought", text: explicitThought });
            }

            if (typeof delta.content === "string" && delta.content.length > 0) {
              const split = splitter.push(delta.content);
              if (split.thought) {
                sendEvent({ type: "thought", text: split.thought });
              }
              if (split.text) {
                const safeText = errFilter.push(split.text);
                if (safeText) {
                  sentTextChars += safeText.length;
                  accumulatedAnswerText += safeText;
                  sendEvent({ type: "text", text: safeText });
                }
              }
            }

            if (Array.isArray(delta.tool_calls)) {
              for (const tc of delta.tool_calls) {
                const idx = typeof tc.index === "number" ? tc.index : 0;
                const existing = toolCallsMap.get(idx) || {
                  id: tc.id || `call_${idx}_${Date.now()}`,
                  name: "",
                  rawArgs: "",
                };
                if (tc.id) existing.id = tc.id;
                if (tc.function?.name) existing.name += tc.function.name;
                if (tc.function?.arguments) existing.rawArgs += tc.function.arguments;
                toolCallsMap.set(idx, existing);
              }
            }
          } catch {
            // Ignore malformed keepalive SSE fragments
          }
        }
      }

      const trailing = splitter.flush();
      if (trailing.thought) sendEvent({ type: "thought", text: trailing.thought });
      const safeTrailing = errFilter.push(trailing.text) + errFilter.flush();
      if (safeTrailing) {
        sentTextChars += safeTrailing.length;
        accumulatedAnswerText += safeTrailing;
        sendEvent({ type: "text", text: safeTrailing });
      }

      return {
        calls: Array.from(toolCallsMap.values()).filter((c) => c.name.trim().length > 0),
        sawToolError: errFilter.sawToolError,
        suppressedErrorText: errFilter.suppressedErrorText,
      };
    };

    let chatRecoveryRetries = 0;
    for (let hop = 0; hop <= maxToolHops; hop++) {
      if (clientClosed) break;
      const allowToolsForHop = hop < maxToolHops;
      const { calls: pendingCalls, sawToolError, suppressedErrorText } =
        await streamXkiroRequest(allowToolsForHop);
      if (
        pendingCalls.length === 0 &&
        sawToolError &&
        chatRecoveryRetries < 2 &&
        hop < maxToolHops
      ) {
        chatRecoveryRetries++;
        messages.push({
          role: "user",
          content:
            "Terjadi error format parameter tool sebelumnya (" +
            suppressedErrorText.trim().slice(0, 220) +
            "). Ulangi pemanggilan tool menggunakan nilai string JSON murni tanpa tag <value#...>.",
        });
        continue;
      }
      if (pendingCalls.length === 0 || hop === maxToolHops) break;

      const isFinalToolHop = hop === maxToolHops - 1;
      messages.push({
        role: "assistant",
        content: "",
        tool_calls: pendingCalls.map((c) => ({
          id: c.id,
          type: "function",
          function: { name: c.name, arguments: c.rawArgs || "{}" },
        })),
      });

      const hasDevTools = pendingCalls.some((c) => c.name.startsWith("devtools"));
      const results = hasDevTools
        ? await (async () => {
            const seq = [];
            for (const c of pendingCalls) {
              seq.push(await executeSingleToolCall(c, isFinalToolHop));
            }
            return seq;
          })()
        : await Promise.all(
            pendingCalls.map((c) => executeSingleToolCall(c, isFinalToolHop))
          );

      for (const r of results) {
        messages.push({
          role: "tool",
          tool_call_id: r.call_id,
          content: r.result,
        });
      }
    }

    if (sentTextChars === 0 && !clientClosed) {
      await streamXkiroRequest(false);
    }

    // Continuation guard for exceptionally long unclosed code blocks
    for (let cont = 0; cont < 2 && !clientClosed; cont++) {
      const fenceCount = (accumulatedAnswerText.match(/```/g) ?? []).length;
      if (fenceCount % 2 === 0 || sentTextChars === 0) break;
      messages.push({ role: "assistant", content: accumulatedAnswerText });
      messages.push({
        role: "user",
        content:
          "Lanjutkan tepat dari karakter terakhir kode/teks sebelumnya tanpa mengulang baris apa pun, selesaikan seluruh kode hingga tuntas, dan tutup blok kode ```.",
      });
      const before = sentTextChars;
      await streamXkiroRequest(false);
      if (sentTextChars === before) break;
    }
  };

  const runToolLoop = async (usePreviousId: boolean) => {
    if (!ai) {
      throw new Error("API_KEY_MISSING");
    }
    const latestBlocks = buildUserContentBlocks(message || "", attachments);
    const singleInput =
      latestBlocks.length === 1 && latestBlocks[0].type === "text"
        ? (latestBlocks[0].text as string)
        : latestBlocks;

    let currentInput: unknown =
      usePreviousId && previousInteractionId
        ? singleInput
        : buildStatelessInput(compactedHistory, message || "", attachments);

    let chainPrevId: string | undefined =
      usePreviousId && previousInteractionId ? previousInteractionId : undefined;

    let sentTextChars = 0;
    let accumulatedAnswerText = "";
    let lastCompletedInteractionId = "";
    const maxToolHops = deepResearch ? 3 : 2;
    const collectedToolFindings: Array<{ tool: string; result: string }> = [];

    for (let hop = 0; hop <= maxToolHops; hop++) {
      if (clientClosed) break;

      const allowTools = hop < maxToolHops;
      const stream = await ai.interactions.create({
        model: activeGeminiModel,
        input: currentInput as never,
        ...(chainPrevId ? { previous_interaction_id: chainPrevId } : {}),
        ...(allowTools ? { tools: CHAT_TOOLS } : {}),
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: validThinkingLevel,
          ...(validThinkingLevel !== "minimal"
            ? { thinking_summaries: "auto" as const }
            : {}),
          max_output_tokens: 65536,
        },
        stream: true,
      });

      let interactionId = "";
      let requiresAction = false;
      const pendingCalls = new Map<
        number,
        { id: string; name: string; rawArgs: string }
      >();

      for await (const event of stream) {
        if (clientClosed) break;

        if (
          event.event_type === "interaction.created" ||
          event.event_type === "interaction.completed"
        ) {
          if (event.interaction?.id) {
            interactionId = event.interaction.id;
            lastCompletedInteractionId = event.interaction.id;
            sendEvent({ type: "meta", interactionId });
          }

          const completed = event.interaction as unknown as
            | { status?: string; output_text?: string }
            | undefined;

          if (completed?.status === "requires_action") {
            requiresAction = true;
          }

          if (
            event.event_type === "interaction.completed" &&
            !requiresAction &&
            sentTextChars === 0 &&
            typeof completed?.output_text === "string" &&
            completed.output_text.length > 0
          ) {
            sentTextChars += completed.output_text.length;
            accumulatedAnswerText += completed.output_text;
            sendEvent({ type: "text", text: completed.output_text });
          }
        } else if (event.event_type === "step.start") {
          const step = (event as unknown as {
            index?: number;
            step?: { id?: string; type?: string; name?: string };
          }).step;
          const index = (event as unknown as { index?: number }).index;
          if (
            typeof index === "number" &&
            step?.type === "function_call" &&
            step.id &&
            step.name
          ) {
            pendingCalls.set(index, {
              id: step.id,
              name: step.name,
              rawArgs: "",
            });
          }
        } else if (event.event_type === "step.delta") {
          const index = (event as unknown as { index?: number }).index;
          const delta = event.delta as Record<string, unknown> | undefined;
          if (!delta) continue;

          if (delta.type === "arguments_delta" && typeof index === "number") {
            const call = pendingCalls.get(index);
            if (call && typeof delta.arguments === "string") {
              call.rawArgs += delta.arguments;
            }
          } else if (
            delta.type === "text" &&
            typeof delta.text === "string" &&
            delta.text.length > 0
          ) {
            sentTextChars += delta.text.length;
            accumulatedAnswerText += delta.text;
            sendEvent({ type: "text", text: delta.text });
          } else if (
            delta.content &&
            typeof delta.content === "object" &&
            !Array.isArray(delta.content) &&
            typeof (delta.content as Record<string, unknown>).text === "string"
          ) {
            const thoughtText = (delta.content as Record<string, unknown>)
              .text as string;
            if (thoughtText) {
              sendEvent({ type: "thought", text: thoughtText });
            }
          } else if (Array.isArray(delta.content)) {
            const joined = delta.content
              .filter(
                (c: Record<string, unknown>) =>
                  c?.type === "text" && typeof c.text === "string"
              )
              .map((c: Record<string, unknown>) => c.text as string)
              .join("");
            if (joined) {
              sendEvent({ type: "thought", text: joined });
            }
          } else if (
            (delta.type === "thought_summary" || delta.type === "thought") &&
            (typeof delta.text === "string" || typeof delta.thought === "string")
          ) {
            const thoughtText =
              typeof delta.text === "string"
                ? delta.text
                : (delta.thought as string);
            if (thoughtText) {
              sendEvent({ type: "thought", text: thoughtText });
            }
          }
        }
      }

      if (!requiresAction || pendingCalls.size === 0 || hop === maxToolHops) {
        break;
      }

      const isFinalToolHop = hop === maxToolHops - 1;
      const calls = Array.from(pendingCalls.values());
      const hasDevToolsCall = calls.some((c) => c.name.startsWith("devtools"));
      const resultSteps = hasDevToolsCall
        ? await (async () => {
            const sequentialResults = [];
            for (const c of calls) {
              sequentialResults.push(await executeSingleToolCall(c, isFinalToolHop));
            }
            return sequentialResults;
          })()
        : await Promise.all(
            calls.map((c) => executeSingleToolCall(c, isFinalToolHop))
          );

      for (const step of resultSteps) {
        collectedToolFindings.push({
          tool: step.name,
          result: step.result.slice(0, 8000),
        });
      }

      chainPrevId = interactionId;
      currentInput = resultSteps;
    }

    // Safety net: if tool loop finished without emitting final text, run a tool-free synthesis stream
    if (sentTextChars === 0 && !clientClosed) {
      const findingsText = collectedToolFindings
        .map((f, idx) => `--- Hasil #${idx + 1} ---\n${f.result}`)
        .join("\n\n");
      const fallbackPrompt = findingsText
        ? `${message || "Pertanyaan pengguna"}\n\nBerikut data yang sudah dikumpulkan:\n${findingsText}\n\nSintesiskan jawaban lengkap dalam Bahasa Indonesia yang rapi dengan sitasi sumber yang tersedia.`
        : message || "";

      const finalStream = await ai.interactions.create({
        model: activeGeminiModel,
        input: buildStatelessInput(compactedHistory, fallbackPrompt, attachments) as never,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: validThinkingLevel,
          ...(validThinkingLevel !== "minimal"
            ? { thinking_summaries: "auto" as const }
            : {}),
          max_output_tokens: 65536,
        },
        stream: true,
      });

      for await (const event of finalStream) {
        if (clientClosed) break;
        if (event.event_type === "interaction.created" && event.interaction?.id) {
          lastCompletedInteractionId = event.interaction.id;
          sendEvent({ type: "meta", interactionId: event.interaction.id });
        } else if (event.event_type === "step.delta") {
          const delta = event.delta as Record<string, unknown> | undefined;
          if (!delta) continue;
          if (
            delta.type === "text" &&
            typeof delta.text === "string" &&
            delta.text.length > 0
          ) {
            sentTextChars += delta.text.length;
            accumulatedAnswerText += delta.text;
            sendEvent({ type: "text", text: delta.text });
          } else if (
            delta.content &&
            typeof delta.content === "object" &&
            !Array.isArray(delta.content) &&
            typeof (delta.content as Record<string, unknown>).text === "string"
          ) {
            const thoughtText = (delta.content as Record<string, unknown>)
              .text as string;
            if (thoughtText) sendEvent({ type: "thought", text: thoughtText });
          }
        }
      }
    }

    // Auto-continuation guard: if an exceptionally long code response left an unclosed ``` fence, continue seamlessly
    for (let cont = 0; cont < 2 && !clientClosed && lastCompletedInteractionId; cont++) {
      const fenceCount = (accumulatedAnswerText.match(/```/g) ?? []).length;
      if (fenceCount % 2 === 0) break;

      const contStream = await ai.interactions.create({
        model: activeGeminiModel,
        input:
          "Lanjutkan tepat dari karakter terakhir kode/teks sebelumnya tanpa mengulang baris apa pun, selesaikan seluruh kode hingga tuntas, dan tutup blok kode ```.",
        previous_interaction_id: lastCompletedInteractionId,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: resolveGeminiThinkingLevel(activeGeminiModel, "low"),
          max_output_tokens: 65536,
        },
        stream: true,
      });

      let addedChars = 0;
      for await (const event of contStream) {
        if (clientClosed) break;
        if (event.event_type === "interaction.created" && event.interaction?.id) {
          lastCompletedInteractionId = event.interaction.id;
          sendEvent({ type: "meta", interactionId: event.interaction.id });
        } else if (event.event_type === "step.delta") {
          const delta = event.delta as Record<string, unknown> | undefined;
          if (
            delta?.type === "text" &&
            typeof delta.text === "string" &&
            delta.text.length > 0
          ) {
            addedChars += delta.text.length;
            sentTextChars += delta.text.length;
            accumulatedAnswerText += delta.text;
            sendEvent({ type: "text", text: delta.text });
          }
        }
      }
      if (addedChars === 0) break;
    }
  };

  try {
    const runGeminiWithRetry = async () => {
      const maxAttempts = 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          try {
            await runToolLoop(Boolean(previousInteractionId));
          } catch (firstErr) {
            const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
            const isExpiredOrInvalidPrev =
              !emittedAnyText &&
              Boolean(previousInteractionId) &&
              (msg.includes("400") ||
                msg.includes("404") ||
                msg.includes("NOT_FOUND") ||
                msg.includes("INVALID_ARGUMENT"));

            if (isExpiredOrInvalidPrev && !clientClosed) {
              await runToolLoop(false);
            } else {
              throw firstErr;
            }
          }
          break;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const isTransient =
            !emittedAnyText &&
            (msg.includes("503") ||
              msg.includes("UNAVAILABLE") ||
              msg.includes("high demand") ||
              msg.includes("ECONNRESET"));
          if (isTransient && attempt < maxAttempts && !clientClosed) {
            await new Promise((r) => setTimeout(r, 450));
            continue;
          }
          throw err;
        }
      }
    };

    if (shouldUseXkiro) {
      try {
        await runXkiroLoop();
      } catch (xkiroErr) {
        if (!emittedAnyText && ai && !clientClosed) {
          await runGeminiWithRetry();
        } else {
          throw xkiroErr;
        }
      }
    } else {
      await runGeminiWithRetry();
    }

    sendEvent({ type: "done" });
  } catch (err) {
    const formatted = formatApiError(err);
    sendEvent({ type: "error", error: formatted.message });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// ============================================================================
// Autonomous AI Agent Endpoint (/api/task)
// ============================================================================

const TASK_TOOLS = [
  ...CHAT_TOOLS,
  {
    type: "function" as const,
    name: "askClarification",
    description:
      "Ask 1-3 concise clarification questions tailored strictly to the specific topic, domain, and details of the user's chat prompt. Never use generic boilerplate questions (such as generic target audience, color theme, or tech stack) unless directly relevant and missing from the chat. Calling this pauses execution and waits for the user's inline answers.",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Specific, contextual short title reflecting the user's exact task (e.g. 'Detail Fitur Aplikasi Kasir' instead of a generic title).",
        },
        context: {
          type: "string",
          description: "Brief 1-sentence reason referencing what from the user's prompt needs confirmation before proceeding.",
        },
        questions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              question: {
                type: "string",
                description: "Specific question grounded in the user's chat topic.",
              },
              options: {
                type: "array",
                items: { type: "string" },
                description: "2-4 short contextual quick-pick choices tailored to this exact question.",
              },
              allowCustom: { type: "boolean" },
            },
            required: ["id", "question"],
          },
        },
      },
      required: ["title", "questions"],
    },
  },
  {
    type: "function" as const,
    name: "createTaskPlan",
    description:
      "Create or update the structured execution plan for the task. Always call this before requesting approval or executing multi-step work.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Concise plan title." },
        goal: { type: "string", description: "Clear objective statement." },
        estimatedComplexity: {
          type: "string",
          enum: ["ringan", "menengah", "kompleks"],
        },
        steps: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              description: { type: "string" },
              toolOrSkill: { type: "string" },
              status: {
                type: "string",
                enum: ["pending", "in_progress", "completed", "failed", "skipped"],
              },
            },
            required: ["id", "title"],
          },
        },
      },
      required: ["title", "goal", "steps"],
    },
  },
  {
    type: "function" as const,
    name: "requestApproval",
    description:
      "Request explicit user approval before starting autonomous execution of the planned steps, installing skills, or writing project files. Calling this pauses execution until the user approves or requests a revision.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        summary: { type: "string" },
        plannedActions: {
          type: "array",
          items: { type: "string" },
        },
        skillsToInstall: {
          type: "array",
          items: { type: "string" },
        },
        riskLevel: {
          type: "string",
          enum: ["rendah", "menengah", "tinggi"],
        },
      },
      required: ["title", "summary", "plannedActions"],
    },
  },
  {
    type: "function" as const,
    name: "updatePlanStep",
    description:
      "Update the live status of a step in the current TaskPlan as you progress through autonomous execution.",
    parameters: {
      type: "object",
      properties: {
        stepId: { type: "string" },
        status: {
          type: "string",
          enum: ["pending", "in_progress", "completed", "failed", "skipped"],
        },
        note: { type: "string" },
      },
      required: ["stepId", "status"],
    },
  },
  {
    type: "function" as const,
    name: "listAvailableSkills",
    description:
      "List already-installed agent skills and the available built-in skill catalog.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
    name: "installSkill",
    description:
      "Install any skill dynamically from GitHub, GitLab, Gist, or any public HTTP(S) URL (`sourceUrl`), OR install from user-provided instructions/attachments (`instructions` + `source: 'user'`), OR author/use a custom skill tailored to the task. Avoid rigid templates — always adapt or import real skill instructions.",
    parameters: {
      type: "object",
      properties: {
        skillId: { type: "string", description: "Kebab-case skill ID." },
        sourceUrl: {
          type: "string",
          description:
            "Optional GitHub, GitLab, Gist, raw markdown, or any public HTTP(S) URL containing a SKILL.md, README.md, or skill JSON.",
        },
        name: { type: "string" },
        description: { type: "string" },
        category: { type: "string" },
        instructions: {
          type: "string",
          description: "Detailed real skill instructions or user-supplied skill content.",
        },
        checklist: {
          type: "array",
          items: { type: "string" },
        },
        statusText: { type: "string" },
      },
      required: ["skillId"],
    },
  },
  {
    type: "function" as const,
    name: "executeSkill",
    description:
      "Load and execute an installed skill (catalog, remote GitHub/GitLab/URL skill, or user-provided skill) to retrieve its full instructions/checklist and optionally run an execution or verification script in the workspace.",
    parameters: {
      type: "object",
      properties: {
        skillId: {
          type: "string",
          description: "ID or exact name of the skill to execute.",
        },
        taskContext: {
          type: "string",
          description: "How the skill applies to the current project or task.",
        },
        runCheckScript: {
          type: "string",
          description:
            "Optional JS/TS script defined or required by the skill to execute inside the workspace.",
        },
        statusText: { type: "string" },
      },
      required: ["skillId"],
    },
  },
  {
    type: "function" as const,
    name: "workspaceWriteFile",
    description:
      "Write a complete file into the sandboxed task workspace (e.g., index.html, styles.css, app.js, src/main.ts, report.md, tests/app.test.ts). ALWAYS write complete, full code from first line to last line without placeholders.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Relative path inside the task workspace." },
        content: { type: "string", description: "Complete file contents." },
        statusText: { type: "string" },
      },
      required: ["path", "content"],
    },
  },
  {
    type: "function" as const,
    name: "workspaceReadFile",
    description: "Read a file from the task workspace.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string" },
      },
      required: ["path"],
    },
  },
  {
    type: "function" as const,
    name: "workspaceListFiles",
    description: "List all files currently in the task workspace.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
    name: "workspaceDeleteFile",
    description: "Delete a file from the task workspace.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string" },
      },
      required: ["path"],
    },
  },
  {
    type: "function" as const,
    name: "runPlugin",
    description:
      "Execute an analysis/engineering plugin on the task workspace (code_metrics, html_audit, json_csv_analyzer, dependency_check).",
    parameters: {
      type: "object",
      properties: {
        plugin: {
          type: "string",
          enum: [
            "code_metrics",
            "html_audit",
            "json_csv_analyzer",
            "dependency_check",
          ],
        },
        targetPath: { type: "string" },
        statusText: { type: "string" },
      },
      required: ["plugin"],
    },
  },
  {
    type: "function" as const,
    name: "verifyWorkspace",
    description:
      "Run real syntax, esbuild TypeScript/JS compilation, JSON validation, HTML & local-asset checks, and completeness verification on the task workspace. MUST be called and pass before calling submitFinalReport when code/files were produced.",
    parameters: {
      type: "object",
      properties: {
        statusText: { type: "string" },
      },
    },
  },
  {
    type: "function" as const,
    name: "runTestScript",
    description:
      "Execute an isolated JavaScript/TypeScript verification or unit-test script inside the task workspace directory (with 8s timeout) to test algorithms, modules, or edge cases.",
    parameters: {
      type: "object",
      properties: {
        scriptCode: {
          type: "string",
          description: "Complete ESM JS/TS test script using node:assert or console checks.",
        },
        statusText: { type: "string" },
      },
      required: ["scriptCode"],
    },
  },
  {
    type: "function" as const,
    name: "submitFinalReport",
    description:
      "Submit the verified final task report after all plan steps are complete and verification has passed.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        summary: { type: "string" },
        deliverables: { type: "array", items: { type: "string" } },
        toolsUsed: { type: "array", items: { type: "string" } },
        skillsUsed: { type: "array", items: { type: "string" } },
        verificationPassed: { type: "boolean" },
        verificationSummary: { type: "string" },
        nextSteps: { type: "array", items: { type: "string" } },
      },
      required: [
        "title",
        "summary",
        "deliverables",
        "verificationPassed",
        "verificationSummary",
      ],
    },
  },
];

function buildAutonomousTaskInstruction(params: {
  style: string;
  customInstructions?: string;
  phaseAction: string;
  projectUrl: string;
  installedSkillsSummary: string;
  workspaceFilesSummary: string;
}): string {
  const styleNote = STYLE_INSTRUCTIONS[params.style] ?? STYLE_INSTRUCTIONS.normal;
  const parts = [
    "Anda adalah **Clint Autonomous Agent** — Agen AI otonom modern dengan penalaran mendalam, kemampuan menginstal & mengeksekusi skill dari mana saja (GitHub, GitLab, URL publik, atau file/teks pengguna), pengelolaan file proyek, plugin, browser automation, debugging, testing, serta verifikasi hasil.",
    "Gunakan bahasa yang sama dengan pengguna (Bahasa Indonesia yang profesional, natural, dan akurat apabila pengguna berbahasa Indonesia).",
    "ATURAN KERAHASIAAN NAMA INTERNAL: Jangan menyebut kata 'MCP', 'Chrome DevTools MCP', 'Graphiti', 'GPT Researcher', atau nama fungsi tool mentah di teks jawaban untuk pengguna. Jelaskan tindakan secara natural.",
    `PROTOKOL SIKLUS TUGAS OTONOM (WAJIB DIPATUHI):
1. **Nanya-nanya Dulu Secara Kontekstual (` + "`askClarification`" + `)**: Pada fase 'start', untuk permintaan pembuatan website, aplikasi, riset, atau proyek baru, WAJIB panggil ` + "`askClarification`" + ` terlebih dahulu (2–3 pertanyaan singkat dengan 2–4 opsi cepat) sebelum ` + "`requestApproval`" + `, kecuali pengguna secara eksplisit menyatakan tidak perlu bertanya / langsung kerjakan. SETIAP pertanyaan, judul, konteks, dan opsi HARUS 100% diturunkan secara spesifik dari isi chat pengguna (misal untuk kasir toko roti: ukuran struk 58mm/80mm, pajak/diskon, atau kategori menu; untuk topik lain: detail nyata dari topik chat tersebut). DILARANG keras menggunakan pertanyaan template generik atau menanyakan hal yang sudah dijelaskan pengguna.
2. **Persetujuan Singkat & Rapi (` + "`requestApproval`" + `)**: Setelah klarifikasi selesai (atau jika instruksi sudah jelas pada fase 'start'/'clarify_answer'), Anda boleh mencatat langkah secara internal dengan ` + "`createTaskPlan`" + ` (opsional, singkat saja), lalu WAJIB panggil ` + "`requestApproval`" + ` dengan ringkasan 1–2 kalimat dan maksimal 4–5 poin rencana nyata yang spesifik sebelum menulis file proyek. Berhenti menunggu persetujuan pengguna. JANGAN menulis file proyek sebelum disetujui!
3. **Instalasi & Eksekusi Skill Dinamis (` + "`installSkill`" + ` + ` + "`executeSkill`" + `)**: Jangan mengandalkan skill template kaku. Jika pengguna menyertakan URL GitHub, GitLab, Gist, tautan web lain, atau memberikan instruksi/lampiran skill sendiri, panggil ` + "`installSkill`" + ` (gunakan ` + "`sourceUrl`" + ` untuk URL atau ` + "`instructions`" + ` untuk skill dari pengguna) lalu WAJIB panggil ` + "`executeSkill`" + ` agar seluruh aturan dan checklist skill tersebut benar-benar dijalankan. Anda juga dapat merancang skill dinamis baru yang spesifik untuk tugas ini dan mengeksekusinya.
4. **Penalaran Nyata & Ringkas**: Saat berpikir sebelum memanggil tool, tuliskan poin-poin langkah nyata yang sedang dianalisis atau dikerjakan sesuai konteks proyek saat ini dalam bahasa pengguna secara ringkas dan mengalir (tanpa daftar checklist template yang berulang).
5. **Eksekusi Penuh Hingga Proyek Jadi (` + "`workspaceWriteFile`" + `)**: Pada fase 'approve', 'revise', atau 'followup', JANGAN berhenti streaming sebelum proyek selesai dibangun! Tulis semua file proyek secara lengkap (` + "`index.html`" + `, ` + "`styles.css`" + `, ` + "`app.js`" + `, modul kode, atau laporan) tanpa placeholder/pemotongan.
6. **Verifikasi & Testing Wajib (` + "`verifyWorkspace`" + ` / ` + "`runTestScript`" + `)**: Sebelum selesai, WAJIB jalankan ` + "`verifyWorkspace`" + ` (dan ` + "`runTestScript`" + ` untuk logika). Perbaiki setiap error hingga lulus 100%.
7. **Laporan Akhir & URL Live Proyek (` + "`submitFinalReport`" + `)**: Setelah verifikasi lulus, panggil ` + "`submitFinalReport`" + ` dan tulis ringkasan akhir yang rapi. Setiap proyek web yang dibuat memiliki URL unik: ${params.projectUrl} — sertakan URL ini secara jelas jika proyek web telah dibuat.`,
    `Status Fase Saat Ini: ${params.phaseAction}.`,
    `URL Proyek Unik Sesi Ini: ${params.projectUrl}`,
    `Skill yang Sudah Terpasang:\n${params.installedSkillsSummary || "(Belum ada skill terpasang)"}`,
    `File di Ruang Kerja Tugas Saat Ini:\n${params.workspaceFilesSummary || "(Ruang kerja masih kosong)"}`,
    "Saat menulis file kode (`workspaceWriteFile`) atau blok kode markdown, SELALU tulis kode lengkap 100% dari awal hingga akhir tanpa komentar pemotongan seperti '// ...' atau 'TODO'.",
    `Gaya bahasa laporan: ${styleNote}`,
  ];

  if (params.customInstructions?.trim()) {
    parts.push(`Instruksi khusus pengguna:\n${params.customInstructions.trim()}`);
  }
  return parts.join("\n\n");
}

app.post("/api/task", async (req, res) => {
  const {
    taskId: rawTaskId,
    message,
    attachments = [],
    history = [],
    previousInteractionId,
    style = "normal",
    customInstructions = "",
    model,
    phaseAction = "start",
    existingPlan,
  } = req.body as {
    taskId?: string;
    message: string;
    attachments?: AttachmentPayload[];
    history?: ChatHistoryMessage[];
    previousInteractionId?: string;
    style?: string;
    customInstructions?: string;
    model?: string;
    phaseAction?: "start" | "clarify_answer" | "approve" | "revise" | "reject" | "followup";
    existingPlan?: Record<string, unknown>;
  };

  if ((!message || !message.trim()) && (!attachments || attachments.length === 0)) {
    res.status(400).json({ error: "Instruksi tugas tidak boleh kosong." });
    return;
  }

  const taskId = (rawTaskId || `task-${Date.now().toString(36)}`).trim();
  const requestedModel = (model || "").trim() || DEEP_REASONING_MODEL_ID;
  const isXkiroModel = !isBuiltinGeminiModel(requestedModel);
  const activeGeminiModel = isBuiltinGeminiModel(requestedModel)
    ? requestedModel
    : DEEP_REASONING_MODEL_ID;
  const compactedHistory = compactChatHistory(history);

  let ai: GoogleGenAI | null = null;
  try {
    ai = getAiClient();
  } catch (err) {
    if (!isXkiroModel) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }
  }

  const xkiroKey = isXkiroModel ? getXkiroApiKey() : null;
  const shouldUseXkiro = Boolean(isXkiroModel && xkiroKey);
  if (!shouldUseXkiro && !ai) {
    res.status(400).json({
      error: "Kunci API Gemini belum tersedia. Silakan periksa panel Settings > Secrets.",
    });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  let clientClosed = false;
  res.on("close", () => {
    if (!res.writableFinished) {
      clientClosed = true;
    }
  });

  let emittedAnyTextOrUi = false;
  let pausedForUserInput = false;

  const sendEvent = (payload: Record<string, unknown>) => {
    if (
      (payload.type === "text" && typeof payload.text === "string" && payload.text.length > 0) ||
      (payload.type === "task_event" && payload.event !== "init")
    ) {
      emittedAnyTextOrUi = true;
    }
    if (!clientClosed && !res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  const projectSlug = getOrCreateProjectSlug(taskId);
  const projectUrl = `https://em.clintai.biz.id/${projectSlug}`;
  const previewPath = `/p/${projectSlug}/`;

  sendEvent({
    type: "task_event",
    event: "init",
    taskId,
    projectSlug,
    projectUrl,
    previewPath,
  });

  const installedSkills = listAvailableSkillsCatalog().installed;
  const initialFiles = workspaceListFiles(taskId);
  const systemInstruction = buildAutonomousTaskInstruction({
    style,
    customInstructions,
    phaseAction,
    projectUrl,
    installedSkillsSummary: installedSkills
      .map((s) => `- ${s.name} (${s.id}): ${s.description}`)
      .join("\n"),
    workspaceFilesSummary: initialFiles
      .map((f) => `- ${f.path} (${f.language}, ${f.size} B)`)
      .join("\n"),
  });

  let currentPlanState: Record<string, unknown> | null = existingPlan ?? null;
  let lastVerificationPassed = false;
  let lastVerificationSummary = "";
  let finalReportSubmitted = false;
  let workspaceModifiedThisTurn = false;
  const taskToolsUsedSet = new Set<string>();
  const taskSkillsUsedSet = new Set<string>();

  const executeTaskTool = async (
    call: { id: string; name: string; rawArgs: string },
    isFinalHop: boolean
  ) => {
    taskToolsUsedSet.add(call.name);
    const args: Record<string, unknown> = parseSanitizedToolArgs(call.rawArgs);

    if (call.name === "askClarification") {
      pausedForUserInput = true;
      const rawQuestions = parseStructuredArray<Record<string, unknown>>(args.questions);
      const clarification = {
        id: `clar-${Date.now().toString(36)}`,
        title: String(args.title || "Klarifikasi Kebutuhan Tugas"),
        context: typeof args.context === "string" ? args.context : undefined,
        questions: rawQuestions.map((q, idx: number) => {
          const qObj = typeof q === "object" && q !== null ? q : { question: String(q) };
          const rawOpts = parseStructuredArray<unknown>(qObj.options);
          return {
            id: String(qObj.id || `q-${idx + 1}`),
            question: String(qObj.question || ""),
            options: rawOpts.length > 0 ? rawOpts.map((o) => String(o)) : undefined,
            allowCustom: parseBooleanArg(qObj.allowCustom, true),
          };
        }),
        status: "waiting",
      };
      sendEvent({
        type: "task_event",
        event: "clarification",
        taskId,
        clarification,
      });
      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify({
          status: "waiting_user_clarification",
          note: "Pertanyaan klarifikasi telah ditampilkan kepada pengguna. Berikan pengantar singkat 1 kalimat saja.",
        }),
      };
    }

    if (call.name === "createTaskPlan") {
      const stepsRaw = parseStructuredArray<Record<string, unknown> | string>(args.steps);
      const plan = {
        id: `plan-${Date.now().toString(36)}`,
        title: String(args.title || "Rencana Eksekusi Tugas"),
        goal: String(args.goal || ""),
        estimatedComplexity: normalizeEnumValue(
          args.estimatedComplexity,
          ["ringan", "menengah", "kompleks"] as const,
          "menengah"
        ),
        steps: stepsRaw.map((rawStep, idx: number) => {
          const s: Record<string, unknown> =
            typeof rawStep === "object" && rawStep !== null
              ? rawStep
              : { title: String(rawStep) };
          return {
            id: String(s.id || `step-${idx + 1}`),
            title: String(s.title || `Langkah ${idx + 1}`),
            description: typeof s.description === "string" ? s.description : undefined,
            toolOrSkill: typeof s.toolOrSkill === "string" ? s.toolOrSkill : undefined,
            status: normalizeEnumValue(
              s.status,
              ["pending", "in_progress", "completed", "failed", "skipped"] as const,
              "pending"
            ),
          };
        }),
        createdAt: Date.now(),
      };
      currentPlanState = plan;
      sendEvent({ type: "task_event", event: "plan", taskId, plan });
      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify({ ok: true, plan }),
      };
    }

    if (call.name === "requestApproval") {
      pausedForUserInput = true;
      const approval = {
        id: `appr-${Date.now().toString(36)}`,
        title: String(args.title || "Persetujuan Eksekusi Tugas"),
        summary: String(args.summary || ""),
        plannedActions: parseStructuredArray<unknown>(args.plannedActions)
          .map((a) => String(a))
          .slice(0, 6),
        skillsToInstall: parseStructuredArray<unknown>(args.skillsToInstall).map((s) =>
          String(s)
        ),
        riskLevel: normalizeEnumValue(
          args.riskLevel,
          ["rendah", "menengah", "tinggi"] as const,
          "rendah"
        ),
        status: "pending",
      };
      sendEvent({ type: "task_event", event: "approval", taskId, approval });
      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify({
          status: "waiting_user_approval",
          note: "Permintaan persetujuan telah ditampilkan di panel bawah. Tulis 1 kalimat pengantar singkat saja.",
        }),
      };
    }

    if (call.name === "updatePlanStep") {
      const stepId = String(args.stepId || "");
      const status = normalizeEnumValue(
        args.status,
        ["pending", "in_progress", "completed", "failed", "skipped"] as const,
        "in_progress"
      );
      const note = typeof args.note === "string" ? args.note : undefined;
      if (currentPlanState && Array.isArray(currentPlanState.steps)) {
        currentPlanState.steps = (
          currentPlanState.steps as Array<Record<string, unknown>>
        ).map((s) => (s.id === stepId ? { ...s, status, ...(note ? { note } : {}) } : s));
      }
      sendEvent({
        type: "task_event",
        event: "plan_step",
        taskId,
        stepId,
        status,
        note,
      });
      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify({ ok: true, stepId, status }),
      };
    }

    if (call.name === "listAvailableSkills") {
      const catalog = listAvailableSkillsCatalog();
      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(catalog),
      };
    }

    if (call.name === "installSkill") {
      const skillId = String(args.skillId || "custom-skill");
      const sourceUrl =
        typeof args.sourceUrl === "string" && args.sourceUrl.trim()
          ? args.sourceUrl.trim()
          : undefined;
      const statusText =
        typeof args.statusText === "string" && args.statusText.trim()
          ? args.statusText.trim()
          : sourceUrl
            ? `Menginstal skill dari ${sourceUrl}`
            : `Menginstal skill: ${args.name || skillId}`;
      const actId = `act-${call.id}`;

      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "skill",
          label: statusText,
          detail: sourceUrl || "Menyiapkan skill...",
          status: "running",
        },
      });

      try {
        const resInstall = await installAgentSkillFromSource({
          skillId,
          sourceUrl,
          name: typeof args.name === "string" ? args.name : undefined,
          description: typeof args.description === "string" ? args.description : undefined,
          category: typeof args.category === "string" ? args.category : undefined,
          instructions:
            typeof args.instructions === "string" ? args.instructions : undefined,
          checklist: (() => {
            const items = parseStructuredArray<unknown>(args.checklist);
            return items.length > 0 ? items.map((x) => String(x)) : undefined;
          })(),
          validateUrl: validatePublicHttpUrl,
        });

        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "skill",
            label: `Using skill: ${resInstall.skill.id}`,
            detail: resInstall.skill.name,
            status: "done",
          },
        });
        taskSkillsUsedSet.add(resInstall.skill.name);
        sendEvent({
          type: "task_event",
          event: "skill_installed",
          taskId,
          skill: resInstall.skill,
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(resInstall),
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "skill",
            label: `Gagal menginstal skill (${skillId})`,
            detail: msg,
            status: "error",
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ error: msg }),
        };
      }
    }

    if (call.name === "executeSkill") {
      const skillQuery = String(args.skillId || "").trim();
      const actId = `act-${call.id}`;
      const found = getInstalledSkill(skillQuery);
      const statusText =
        typeof args.statusText === "string" && args.statusText.trim()
          ? args.statusText.trim()
          : `Menjalankan skill: ${found?.name || skillQuery}`;

      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "skill",
          label: statusText,
          detail: found?.category || "Skill Execution",
          status: "running",
        },
      });

      if (!found) {
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "skill",
            label: `Skill '${skillQuery}' belum terpasang`,
            detail: "Instal terlebih dahulu dengan installSkill",
            status: "error",
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            error: `Skill '${skillQuery}' tidak ditemukan. Instal terlebih dahulu menggunakan installSkill.`,
          }),
        };
      }

      let scriptResult: Record<string, unknown> | undefined;
      if (typeof args.runCheckScript === "string" && args.runCheckScript.trim()) {
        scriptResult = await runIsolatedTestScript({
          taskId,
          scriptCode: args.runCheckScript.trim(),
        });
      }

      taskSkillsUsedSet.add(found.name);
      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "skill",
          label: `Menjalankan skill: ${found.name}`,
          detail: "Panduan & checklist aktif",
          status: "done",
        },
      });

      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify({
          ok: true,
          skill: found,
          taskContext: typeof args.taskContext === "string" ? args.taskContext : "",
          ...(scriptResult ? { scriptResult } : {}),
          _instruction:
            "Terapkan seluruh instruksi dan checklist skill ini ke dalam file proyek Anda.",
        }),
      };
    }

    if (call.name === "workspaceWriteFile") {
      const filePath = String(args.path || "");
      const content = String(args.content || "");
      const statusText =
        typeof args.statusText === "string" && args.statusText.trim()
          ? args.statusText.trim()
          : `Menulis file ${filePath}`;
      const actId = `act-${call.id}`;
      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "file",
          label: statusText,
          detail: filePath,
          status: "running",
        },
      });
      try {
        const written = workspaceWriteFile(taskId, filePath, content);
        workspaceModifiedThisTurn = true;
        const files = workspaceListFiles(taskId);
        const previewEntry =
          files.find((f) => f.path === "index.html")?.path ||
          files.find((f) => f.language === "html")?.path;
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "file",
            label: `Membuat ${written.path}`,
            detail: `${written.size} B`,
            status: "done",
          },
        });
        sendEvent({
          type: "task_event",
          event: "workspace_files",
          taskId,
          files,
          previewEntryPath: previewEntry,
          projectSlug,
          projectUrl,
          previewPath,
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            ok: true,
            file: written,
            totalFiles: files.length,
            projectUrl,
          }),
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "file",
            label: `Gagal menulis ${filePath}`,
            detail: msg,
            status: "error",
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ error: msg }),
        };
      }
    }

    if (call.name === "workspaceReadFile") {
      try {
        const file = workspaceReadFile(taskId, String(args.path || ""));
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(file),
        };
      } catch (err) {
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            error: err instanceof Error ? err.message : String(err),
          }),
        };
      }
    }

    if (call.name === "workspaceListFiles") {
      const files = workspaceListFiles(taskId);
      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify({ taskId, files }),
      };
    }

    if (call.name === "workspaceDeleteFile") {
      try {
        const deleted = workspaceDeleteFile(taskId, String(args.path || ""));
        const files = workspaceListFiles(taskId);
        sendEvent({
          type: "task_event",
          event: "workspace_files",
          taskId,
          files,
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(deleted),
        };
      } catch (err) {
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            error: err instanceof Error ? err.message : String(err),
          }),
        };
      }
    }

    if (call.name === "runPlugin") {
      const plugin = normalizeEnumValue(
        args.plugin,
        ["code_metrics", "html_audit", "json_csv_analyzer", "dependency_check"] as const,
        "code_metrics"
      );
      const actId = `act-${call.id}`;
      const label =
        typeof args.statusText === "string" && args.statusText.trim()
          ? args.statusText.trim()
          : `Menjalankan plugin ${plugin}`;
      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "plugin",
          label,
          detail: plugin,
          status: "running",
          toolName: `Plugin: ${plugin}`,
        },
      });
      try {
        const pluginOut = await runWorkspacePlugin({
          taskId,
          plugin,
          targetPath: typeof args.targetPath === "string" ? args.targetPath : undefined,
        });
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "plugin",
            label,
            detail: "Selesai",
            status: "done",
            toolName: `Plugin: ${plugin}`,
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(pluginOut),
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "plugin",
            label,
            detail: msg,
            status: "error",
            toolName: `Plugin: ${plugin}`,
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ error: msg }),
        };
      }
    }

    if (call.name === "verifyWorkspace") {
      const actId = `act-${call.id}`;
      const label =
        typeof args.statusText === "string" && args.statusText.trim()
          ? args.statusText.trim()
          : "Memverifikasi integritas & sintaks hasil kerja";
      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "verify",
          label,
          detail: "Menjalankan pemeriksaan...",
          status: "running",
          toolName: "Verifier",
        },
      });
      const report = await verifyWorkspace(taskId);
      lastVerificationPassed = report.passed;
      lastVerificationSummary = report.summary;
      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "verify",
          label: report.passed ? "Verifikasi ruang kerja lulus" : "Verifikasi menemukan masalah",
          detail: report.summary,
          status: report.passed ? "done" : "error",
          toolName: "Verifier",
        },
      });
      sendEvent({
        type: "task_event",
        event: "verification",
        taskId,
        verification: report,
      });
      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(report),
      };
    }

    if (call.name === "runTestScript") {
      const actId = `act-${call.id}`;
      const label =
        typeof args.statusText === "string" && args.statusText.trim()
          ? args.statusText.trim()
          : "Menjalankan skrip pengujian otomatis";
      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "verify",
          label,
          detail: "Eksekusi tes terisolasi...",
          status: "running",
          toolName: "Test Runner",
        },
      });
      const testRes = await runIsolatedTestScript({
        taskId,
        scriptCode: String(args.scriptCode || ""),
      });
      if (testRes.passed) {
        lastVerificationPassed = true;
      }
      sendEvent({
        type: "activity",
        activity: {
          id: actId,
          kind: "verify",
          label: testRes.passed ? "Pengujian otomatis lulus" : "Pengujian otomatis gagal",
          detail: testRes.passed
            ? testRes.stdout.slice(0, 120) || "Exit code 0"
            : testRes.stderr.slice(0, 140) || `Exit code ${testRes.exitCode}`,
          status: testRes.passed ? "done" : "error",
          toolName: "Test Runner",
        },
      });
      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(testRes),
      };
    }

    if (call.name === "submitFinalReport") {
      const files = workspaceListFiles(taskId);
      if (files.length > 0 && !lastVerificationPassed) {
        const autoCheck = await verifyWorkspace(taskId);
        lastVerificationPassed = autoCheck.passed;
        sendEvent({
          type: "task_event",
          event: "verification",
          taskId,
          verification: autoCheck,
        });
        if (!autoCheck.passed) {
          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({
              rejected: true,
              reason:
                "Verifikasi otomatis menemukan error pada ruang kerja. Perbaiki error berikut sebelum submitFinalReport.",
              verification: autoCheck,
            }),
          };
        }
      }

      const deliverablesArr = parseStructuredArray<unknown>(args.deliverables);
      const toolsUsedArr = parseStructuredArray<unknown>(args.toolsUsed);
      const skillsUsedArr = parseStructuredArray<unknown>(args.skillsUsed);
      const nextStepsArr = parseStructuredArray<unknown>(args.nextSteps);
      const verPassedArg = parseBooleanArg(args.verificationPassed, lastVerificationPassed);

      const finalReport = {
        title: String(args.title || "Laporan Akhir Tugas"),
        summary: String(args.summary || ""),
        deliverables:
          deliverablesArr.length > 0
            ? deliverablesArr.map((d) => String(d))
            : files.map((f) => f.path),
        toolsUsed: toolsUsedArr.map((t) => String(t)),
        skillsUsed: skillsUsedArr.map((s) => String(s)),
        verificationPassed: Boolean(
          verPassedArg && (files.length === 0 || lastVerificationPassed)
        ),
        verificationSummary: String(
          args.verificationSummary || "Hasil telah diverifikasi."
        ),
        ...(files.length > 0
          ? {
              projectSlug,
              projectUrl,
              previewPath,
            }
          : {}),
        nextSteps:
          nextStepsArr.length > 0 ? nextStepsArr.map((n) => String(n)) : undefined,
      };

      finalReportSubmitted = true;
      sendEvent({
        type: "task_event",
        event: "final_report",
        taskId,
        report: finalReport,
      });

      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify({
          ok: true,
          report: finalReport,
          ...(files.length > 0 ? { projectUrl, previewPath } : {}),
        }),
      };
    }

    // Fallback to shared chat tools (webSearch, scrapeApp, devtools*, graphiti*, gptResearcher*)
    const chatRes = await (async () => {
      let parsedArgs: Record<string, unknown> = args;
      if (call.name === "webSearch") {
        const q = String(parsedArgs.query || message || "").trim();
        const statusText =
          typeof parsedArgs.statusText === "string" && parsedArgs.statusText.trim()
            ? parsedArgs.statusText.trim()
            : `Mencari: ${q}`;
        const actId = `act-${call.id}`;
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "search",
            label: statusText,
            detail: q,
            status: "running",
            toolName: "Web Search",
          },
        });
        const searchRes = await performWebSearch(q, true);
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "search",
            label: statusText,
            detail: q,
            status: "done",
            toolName: "Web Search",
            sources: searchRes.results.map((r) => ({ title: r.title, url: r.url })),
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(searchRes),
        };
      }

      if (call.name === "scrapeApp") {
        const targetUrl = String(parsedArgs.url || "").trim();
        const statusText =
          typeof parsedArgs.statusText === "string" && parsedArgs.statusText.trim()
            ? parsedArgs.statusText.trim()
            : `Membaca ${targetUrl}`;
        const actId = `act-${call.id}`;
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "scrape",
            label: statusText,
            detail: targetUrl,
            status: "running",
            toolName: "Web Extractor",
          },
        });
        try {
          const scrapeRes = await performScrapeApp(targetUrl);
          sendEvent({
            type: "activity",
            activity: {
              id: actId,
              kind: "scrape",
              label: statusText,
              detail: scrapeRes.title || targetUrl,
              status: "done",
              toolName: "Web Extractor",
              sources: [{ title: scrapeRes.title || targetUrl, url: scrapeRes.url }],
            },
          });
          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(scrapeRes),
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          sendEvent({
            type: "activity",
            activity: {
              id: actId,
              kind: "scrape",
              label: statusText,
              detail: msg,
              status: "error",
              toolName: "Web Extractor",
            },
          });
          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({ error: msg }),
          };
        }
      }

      if (call.name === "gptResearcher") {
        const topic = String(parsedArgs.topic || message || "").trim();
        const mode =
          parsedArgs.mode === "quick_search" ? "quick_search" : "deep_research";
        const reportType =
          parsedArgs.reportType === "outline_report" ||
          parsedArgs.reportType === "subtopic_report"
            ? parsedArgs.reportType
            : "research_report";
        const statusText =
          typeof parsedArgs.statusText === "string" && parsedArgs.statusText.trim()
            ? parsedArgs.statusText.trim()
            : `Meneliti mendalam: ${topic}`;
        const actId = `act-${call.id}`;
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "researcher",
            label: statusText,
            detail: topic,
            status: "running",
            toolName: "Deep Researcher",
          },
        });
        const r = await runGptResearcher({
          ai,
          topic,
          mode,
          reportType,
          performWebSearch,
          performScrapeApp,
          onStage: (stageLabel, sources) => {
            sendEvent({
              type: "activity",
              activity: {
                id: actId,
                kind: "researcher",
                label: stageLabel,
                detail: topic,
                status: "running",
                toolName: "Deep Researcher",
                sources,
              },
            });
          },
        });
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "researcher",
            label: statusText,
            detail: `${r.sources.length} sumber`,
            status: "done",
            toolName: "Deep Researcher",
            sources: r.sources.map((s) => ({ title: s.title, url: s.url })),
          },
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(r),
        };
      }

      if (call.name === "gptResearcherGetSources") {
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(
            getLastGptResearcherSources(
              typeof parsedArgs.topic === "string" ? parsedArgs.topic : undefined
            )
          ),
        };
      }

      if (call.name.startsWith("devtools")) {
        const actId = `act-${call.id}`;
        const label =
          typeof parsedArgs.statusText === "string" && parsedArgs.statusText.trim()
            ? parsedArgs.statusText.trim()
            : call.name === "devtoolsOpenPage"
              ? `Membuka halaman ${String(parsedArgs.url || "")}`
              : call.name === "devtoolsInspect"
                ? `Memeriksa halaman (${String(parsedArgs.mode || "snapshot")})`
                : `Berinteraksi di browser (${String(parsedArgs.action || "")})`;
        sendEvent({
          type: "activity",
          activity: {
            id: actId,
            kind: "devtools",
            label,
            detail: "Browser Automation",
            status: "running",
            toolName: "Browser Automation",
          },
        });
        try {
          if (call.name === "devtoolsOpenPage") {
            const safeUrl = await validatePublicHttpUrl(String(parsedArgs.url || ""));
            const pw = Number(parsedArgs.width);
            const ph = Number(parsedArgs.height);
            const resOpen = await chromeDevToolsMcp.openPage(
              safeUrl.toString(),
              Number.isFinite(pw) && pw > 0 ? pw : undefined,
              Number.isFinite(ph) && ph > 0 ? ph : undefined
            );
            sendEvent({
              type: "activity",
              activity: {
                id: actId,
                kind: "devtools",
                label,
                detail: safeUrl.hostname,
                status: "done",
                toolName: "Browser Automation",
                sources: [{ title: safeUrl.hostname, url: safeUrl.toString() }],
              },
            });
            return {
              type: "function_result" as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify(resOpen),
            };
          }
          const pageId = await chromeDevToolsMcp.resolvePageId();
          if (call.name === "devtoolsInspect") {
            const mode = String(parsedArgs.mode || "snapshot");
            const isFullPage = parseBooleanArg(parsedArgs.fullPage, false);
            const toolMap: Record<string, { tool: string; args: Record<string, unknown> }> = {
              screenshot: {
                tool: "take_screenshot",
                args: {
                  pageId,
                  format: "jpeg",
                  quality: 75,
                  ...(isFullPage ? { fullPage: true } : {}),
                },
              },
              console: {
                tool: "list_console_messages",
                args: { pageId, includePreservedMessages: true },
              },
              network: {
                tool: "list_network_requests",
                args: { pageId, includePreservedRequests: true },
              },
              lighthouse: {
                tool: "lighthouse_audit",
                args: { pageId, mode: "navigation", device: "desktop" },
              },
              styles: {
                tool: "get_css_styles",
                args: { pageId, uid: String(parsedArgs.uid || "") },
              },
              evaluate: {
                tool: "evaluate_script",
                args: { pageId, function: String(parsedArgs.expression || "() => document.title") },
              },
              snapshot: {
                tool: "take_snapshot",
                args: { pageId },
              },
            };
            const picked = toolMap[mode] || toolMap.snapshot;
            const tRes = await chromeDevToolsMcp.callTool(picked.tool, picked.args);
            const firstImg = tRes.images[0];
            const screenshot =
              firstImg && firstImg.mimeType.startsWith("image/")
                ? `data:${firstImg.mimeType};base64,${firstImg.data}`
                : undefined;
            sendEvent({
              type: "activity",
              activity: {
                id: actId,
                kind: "devtools",
                label,
                detail: screenshot ? "Tangkapan layar diambil" : "Selesai",
                status: "done",
                toolName: "Browser Automation",
                screenshot,
              },
            });
            return {
              type: "function_result" as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify({
                ok: !tRes.isError,
                hasScreenshot: Boolean(screenshot),
                output: tRes.text,
              }),
            };
          }

          const action = String(parsedArgs.action || "click");
          const toolRes = await chromeDevToolsMcp.callTool(action, {
            pageId,
            ...(parsedArgs.uid ? { uid: String(parsedArgs.uid) } : {}),
            ...(parsedArgs.text ? { value: String(parsedArgs.text), text: [String(parsedArgs.text)] } : {}),
            ...(parsedArgs.key ? { key: String(parsedArgs.key) } : {}),
          });
          sendEvent({
            type: "activity",
            activity: {
              id: actId,
              kind: "devtools",
              label,
              detail: "Selesai",
              status: "done",
              toolName: "Browser Automation",
            },
          });
          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(toolRes),
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          sendEvent({
            type: "activity",
            activity: {
              id: actId,
              kind: "devtools",
              label,
              detail: msg,
              status: "error",
              toolName: "Browser Automation",
            },
          });
          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({ error: msg }),
          };
        }
      }

      if (call.name === "graphitiAddEpisode" && ai) {
        const gRes = await graphitiMemory.addEpisode({
          ai,
          name: String(parsedArgs.name || "Tugas"),
          episodeBody: String(parsedArgs.episodeBody || ""),
          groupId: typeof parsedArgs.groupId === "string" ? parsedArgs.groupId : "tasks",
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(gRes),
        };
      }

      if (call.name === "graphitiSearch") {
        const sRes = graphitiMemory.search({
          query: String(parsedArgs.query || ""),
          mode:
            parsedArgs.mode === "nodes" || parsedArgs.mode === "episodes"
              ? parsedArgs.mode
              : "facts",
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(sRes),
        };
      }

      if (call.name === "graphitiManage") {
        const mRes = graphitiMemory.manage({
          action:
            parsedArgs.action === "list_episodes" ||
            parsedArgs.action === "delete_episode" ||
            parsedArgs.action === "clear_group"
              ? parsedArgs.action
              : "stats",
          episodeId:
            typeof parsedArgs.episodeId === "string" ? parsedArgs.episodeId : undefined,
          groupId:
            typeof parsedArgs.groupId === "string" ? parsedArgs.groupId : undefined,
        });
        return {
          type: "function_result" as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(mRes),
        };
      }

      return {
        type: "function_result" as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify({
          error: `Unknown tool: ${call.name}`,
          ...(isFinalHop ? { _instruction: "Segera selesaikan laporan akhir." } : {}),
        }),
      };
    })();

    return chatRes;
  };

  const maxTaskHops = 20;

  const runGeminiTaskLoop = async (
    usePreviousId: boolean,
    modelOverride?: string
  ) => {
    if (!ai) throw new Error("API_KEY_MISSING");
    const targetModel = modelOverride || activeGeminiModel;

    const latestBlocks = buildUserContentBlocks(message || "", attachments);
    const singleInput =
      latestBlocks.length === 1 && latestBlocks[0].type === "text"
        ? (latestBlocks[0].text as string)
        : latestBlocks;

    let currentInput: unknown =
      usePreviousId && previousInteractionId
        ? singleInput
        : buildStatelessInput(compactedHistory, message || "", attachments);

    let chainPrevId: string | undefined =
      usePreviousId && previousInteractionId ? previousInteractionId : undefined;

    let sentChars = 0;
    let emptyRetries = 0;
    let projectBuildNudges = 0;

    for (let hop = 0; hop <= maxTaskHops; hop++) {
      if (clientClosed) break;

      const allowTools = hop < maxTaskHops && !pausedForUserInput;
      const validThinking = resolveGeminiThinkingLevel(
        targetModel,
        emptyRetries > 0
          ? "medium"
          : targetModel === DEEP_REASONING_MODEL_ID
            ? "xhigh"
            : "high"
      );
      const stream = await ai.interactions.create({
        model: targetModel,
        input: currentInput as never,
        ...(chainPrevId ? { previous_interaction_id: chainPrevId } : {}),
        ...(allowTools ? { tools: TASK_TOOLS } : {}),
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: validThinking,
          thinking_summaries: "auto" as const,
          max_output_tokens: 65536,
        },
        stream: true,
      });

      let interactionId = "";
      let requiresAction = false;
      const pendingCalls = new Map<
        number,
        { id: string; name: string; rawArgs: string }
      >();

      for await (const event of stream) {
        if (clientClosed) break;
        if (
          event.event_type === "interaction.created" ||
          event.event_type === "interaction.completed"
        ) {
          if (event.interaction?.id) {
            interactionId = event.interaction.id;
            sendEvent({ type: "meta", interactionId });
          }
          const completed = event.interaction as unknown as
            | { status?: string; output_text?: string }
            | undefined;
          if (completed?.status === "requires_action") {
            requiresAction = true;
          }
          if (
            event.event_type === "interaction.completed" &&
            !requiresAction &&
            sentChars === 0 &&
            typeof completed?.output_text === "string" &&
            completed.output_text.length > 0
          ) {
            sentChars += completed.output_text.length;
            sendEvent({ type: "text", text: completed.output_text });
          }
        } else if (event.event_type === "step.start") {
          const step = (event as unknown as {
            index?: number;
            step?: { id?: string; type?: string; name?: string };
          }).step;
          const index = (event as unknown as { index?: number }).index;
          if (
            typeof index === "number" &&
            step?.type === "function_call" &&
            step.id &&
            step.name
          ) {
            pendingCalls.set(index, {
              id: step.id,
              name: step.name,
              rawArgs: "",
            });
          }
        } else if (event.event_type === "step.delta") {
          const index = (event as unknown as { index?: number }).index;
          const delta = event.delta as Record<string, unknown> | undefined;
          if (!delta) continue;
          if (delta.type === "arguments_delta" && typeof index === "number") {
            const call = pendingCalls.get(index);
            if (call && typeof delta.arguments === "string") {
              call.rawArgs += delta.arguments;
            }
          } else if (
            delta.type === "text" &&
            typeof delta.text === "string" &&
            delta.text.length > 0
          ) {
            sentChars += delta.text.length;
            sendEvent({ type: "text", text: delta.text });
          } else if (
            delta.content &&
            typeof delta.content === "object" &&
            !Array.isArray(delta.content) &&
            typeof (delta.content as Record<string, unknown>).text === "string"
          ) {
            const thoughtText = (delta.content as Record<string, unknown>)
              .text as string;
            if (thoughtText) sendEvent({ type: "thought", text: thoughtText });
          } else if (Array.isArray(delta.content)) {
            const joined = delta.content
              .filter(
                (c: Record<string, unknown>) =>
                  c?.type === "text" && typeof c.text === "string"
              )
              .map((c: Record<string, unknown>) => c.text as string)
              .join("");
            if (joined) sendEvent({ type: "thought", text: joined });
          } else if (
            (delta.type === "thought_summary" || delta.type === "thought") &&
            (typeof delta.text === "string" || typeof delta.thought === "string")
          ) {
            const thoughtText =
              typeof delta.text === "string"
                ? delta.text
                : (delta.thought as string);
            if (thoughtText) sendEvent({ type: "thought", text: thoughtText });
          }
        }
      }

      if (!requiresAction || pendingCalls.size === 0 || hop === maxTaskHops) {
        const isExecutionPhase =
          phaseAction === "approve" || phaseAction === "revise" || phaseAction === "followup";
        const currentFilesCount = workspaceListFiles(taskId).length;

        if (
          isExecutionPhase &&
          !pausedForUserInput &&
          !finalReportSubmitted &&
          currentFilesCount === 0 &&
          projectBuildNudges < 3 &&
          hop < maxTaskHops &&
          !/(riset|search|research|audit|analisis)/i.test(message || "")
        ) {
          projectBuildNudges++;
          if (interactionId) chainPrevId = interactionId;
          currentInput =
            "Anda belum membuat file proyek di ruang kerja. Jangan berhenti dulu! Segera bangun seluruh file proyek lengkap menggunakan `workspaceWriteFile`, jalankan `verifyWorkspace`, dan panggil `submitFinalReport`.";
          continue;
        }

        if (
          isExecutionPhase &&
          !pausedForUserInput &&
          workspaceModifiedThisTurn &&
          !finalReportSubmitted &&
          projectBuildNudges < 3 &&
          hop < maxTaskHops
        ) {
          projectBuildNudges++;
          if (interactionId) chainPrevId = interactionId;
          currentInput =
            "File proyek telah dibuat. Pastikan seluruh file lengkap, jalankan `verifyWorkspace`, lalu panggil `submitFinalReport` beserta ringkasan akhir.";
          continue;
        }

        if (
          sentChars === 0 &&
          !emittedAnyTextOrUi &&
          !pausedForUserInput &&
          emptyRetries < 2 &&
          hop < maxTaskHops
        ) {
          emptyRetries++;
          if (interactionId) chainPrevId = interactionId;
          currentInput =
            phaseAction === "start"
              ? "Lanjutkan sekarang: panggil tool `askClarification` atau `requestApproval` sesuai instruksi pengguna."
              : "Lanjutkan eksekusi langkah berikutnya menggunakan tool yang tersedia atau berikan laporan akhir.";
          continue;
        }
        break;
      }

      const calls = Array.from(pendingCalls.values());
      const isFinalHop = hop === maxTaskHops - 1;
      const resultSteps = [];
      for (const c of calls) {
        resultSteps.push(await executeTaskTool(c, isFinalHop));
      }

      chainPrevId = interactionId;
      currentInput = resultSteps;

      if (pausedForUserInput) {
        // Run one concise tool-free closing remark and stop cleanly
        const wrapStream = await ai.interactions.create({
          model: targetModel,
          input: currentInput as never,
          previous_interaction_id: chainPrevId,
          system_instruction: systemInstruction,
          generation_config: {
            thinking_level: resolveGeminiThinkingLevel(targetModel, "low"),
            max_output_tokens: 2048,
          },
          stream: true,
        });
        for await (const ev of wrapStream) {
          if (clientClosed) break;
          if (ev.event_type === "interaction.created" && ev.interaction?.id) {
            sendEvent({ type: "meta", interactionId: ev.interaction.id });
          } else if (ev.event_type === "step.delta") {
            const delta = ev.delta as Record<string, unknown> | undefined;
            if (delta?.type === "text" && typeof delta.text === "string" && delta.text) {
              sendEvent({ type: "text", text: delta.text });
            }
          }
        }
        break;
      }
    }
  };

  const runXkiroTaskLoop = async () => {
    const messages: Array<Record<string, unknown>> = [
      { role: "system", content: systemInstruction },
    ];
    for (const msg of compactedHistory) {
      if (msg.role === "user") {
        messages.push({ role: "user", content: msg.content });
      } else if (msg.content.trim()) {
        messages.push({ role: "assistant", content: msg.content });
      }
    }
    messages.push({ role: "user", content: message || "Lanjutkan tugas." });

    const openAiTools = toOpenAiTools(TASK_TOOLS);

    let recoveryRetries = 0;

    for (let hop = 0; hop <= maxTaskHops; hop++) {
      if (clientClosed) break;
      const allowTools = hop < maxTaskHops && !pausedForUserInput;
      const splitter = new ThinkTagSplitter();
      const errFilter = new UpstreamToolErrorFilter();

      const upstream = await fetch("https://xkiro.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${xkiroKey}`,
        },
        body: JSON.stringify({
          model: requestedModel,
          messages,
          stream: true,
          max_tokens: 32768,
          reasoning_effort: "high",
          reasoning: { effort: "high" },
          enable_thinking: true,
          ...(allowTools ? { tools: openAiTools } : {}),
        }),
      });

      if (!upstream.ok || !upstream.body) {
        const errBody = await upstream.text().catch(() => "");
        throw new Error(
          `xKiro API error (${upstream.status}): ${errBody.slice(0, 300) || upstream.statusText}`
        );
      }

      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = "";
      const toolCallsMap = new Map<
        number,
        { id: string; name: string; rawArgs: string }
      >();

      while (true) {
        const { done, value } = await reader.read();
        if (done || clientClosed) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split("\n");
        sseBuffer = lines.pop() || "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr || payloadStr === "[DONE]") continue;
          try {
            const chunk = JSON.parse(payloadStr) as {
              choices?: Array<{
                delta?: {
                  content?: string;
                  reasoning_content?: string;
                  reasoning?: string;
                  tool_calls?: Array<{
                    index?: number;
                    id?: string;
                    function?: { name?: string; arguments?: string };
                  }>;
                };
              }>;
            };
            const delta = chunk.choices?.[0]?.delta;
            if (!delta) continue;
            const explicitThought = delta.reasoning_content || delta.reasoning;
            if (typeof explicitThought === "string" && explicitThought.length > 0) {
              sendEvent({ type: "thought", text: explicitThought });
            }
            if (typeof delta.content === "string" && delta.content.length > 0) {
              const split = splitter.push(delta.content);
              if (split.thought) sendEvent({ type: "thought", text: split.thought });
              if (split.text) {
                const safe = errFilter.push(split.text);
                if (safe) sendEvent({ type: "text", text: safe });
              }
            }
            if (Array.isArray(delta.tool_calls)) {
              for (const tc of delta.tool_calls) {
                const idx = typeof tc.index === "number" ? tc.index : 0;
                const existing = toolCallsMap.get(idx) || {
                  id: tc.id || `call_${idx}_${Date.now()}`,
                  name: "",
                  rawArgs: "",
                };
                if (tc.id) existing.id = tc.id;
                if (tc.function?.name) existing.name += tc.function.name;
                if (tc.function?.arguments) existing.rawArgs += tc.function.arguments;
                toolCallsMap.set(idx, existing);
              }
            }
          } catch {
            // Ignore malformed SSE chunk
          }
        }
      }

      const trailing = splitter.flush();
      if (trailing.thought) sendEvent({ type: "thought", text: trailing.thought });
      const safeTrailing = errFilter.push(trailing.text) + errFilter.flush();
      if (safeTrailing) sendEvent({ type: "text", text: safeTrailing });

      const calls = Array.from(toolCallsMap.values()).filter((c) => c.name.trim());
      if (calls.length === 0 && errFilter.sawToolError) {
        if (recoveryRetries < 2 && hop < maxTaskHops) {
          recoveryRetries++;
          messages.push({
            role: "user",
            content:
              "Terjadi error validasi argumen tool sebelumnya (" +
              errFilter.suppressedErrorText.trim().slice(0, 220) +
              "). Ulangi pemanggilan tool dengan argumen JSON murni (tanpa tag <value#...> atau markup XML apa pun pada nilai string).",
          });
          continue;
        }
        if (!emittedAnyTextOrUi && ai && !clientClosed) {
          throw new Error("XKIRO_TOOL_VALIDATION_FALLBACK");
        }
        sendEvent({
          type: "text",
          text: "Pemanggilan tool gagal diproses oleh penyedia model. Silakan coba ulangi atau pilih model Clint Core / Clint 4 Hydrogen.",
        });
        break;
      }
      if (calls.length === 0) {
        const isExecutionPhase =
          phaseAction === "approve" || phaseAction === "revise" || phaseAction === "followup";
        if (
          isExecutionPhase &&
          !pausedForUserInput &&
          !finalReportSubmitted &&
          workspaceListFiles(taskId).length === 0 &&
          recoveryRetries < 2 &&
          hop < maxTaskHops &&
          !/(riset|search|research|audit|analisis)/i.test(message || "")
        ) {
          recoveryRetries++;
          messages.push({
            role: "user",
            content:
              "Anda belum menulis file proyek. Jangan berhenti sebelum proyek selesai—segera buat semua file dengan `workspaceWriteFile`, jalankan `verifyWorkspace`, dan akhiri dengan `submitFinalReport`.",
          });
          continue;
        }
      }
      if (calls.length === 0 || hop === maxTaskHops) break;

      messages.push({
        role: "assistant",
        content: "",
        tool_calls: calls.map((c) => ({
          id: c.id,
          type: "function",
          function: { name: c.name, arguments: c.rawArgs || "{}" },
        })),
      });

      const isFinalHop = hop === maxTaskHops - 1;
      for (const c of calls) {
        const resStep = await executeTaskTool(c, isFinalHop);
        messages.push({
          role: "tool",
          tool_call_id: resStep.call_id,
          content: resStep.result,
        });
      }

      if (pausedForUserInput) {
        // Stop after sending tool results for pause
        break;
      }
    }
  };

  try {
    if (shouldUseXkiro) {
      try {
        await runXkiroTaskLoop();
      } catch (xkiroErr) {
        if (!emittedAnyTextOrUi && ai && !clientClosed) {
          try {
            await runGeminiTaskLoop(Boolean(previousInteractionId));
          } catch {
            await runGeminiTaskLoop(false, BUILTIN_MODEL_ID);
          }
        } else {
          throw xkiroErr;
        }
      }
    } else {
      try {
        await runGeminiTaskLoop(Boolean(previousInteractionId));
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
        const isExpiredPrev =
          !emittedAnyTextOrUi &&
          Boolean(previousInteractionId) &&
          (msg.includes("400") ||
            msg.includes("404") ||
            msg.includes("NOT_FOUND") ||
            msg.includes("INVALID_ARGUMENT"));
        const isOverloadedDeepModel =
          !emittedAnyTextOrUi &&
          activeGeminiModel !== BUILTIN_MODEL_ID &&
          (msg.includes("503") ||
            msg.includes("high demand") ||
            msg.includes("UNAVAILABLE") ||
            msg.includes("429"));
        if (isExpiredPrev && !clientClosed) {
          await runGeminiTaskLoop(false);
        } else if (isOverloadedDeepModel && !clientClosed) {
          await runGeminiTaskLoop(false, BUILTIN_MODEL_ID);
        } else {
          throw firstErr;
        }
      }
    }

    if (!pausedForUserInput && !finalReportSubmitted && workspaceModifiedThisTurn && !clientClosed) {
      const latestFiles = workspaceListFiles(taskId);
      if (latestFiles.length > 0) {
        if (!lastVerificationPassed) {
          const autoCheck = await verifyWorkspace(taskId);
          lastVerificationPassed = autoCheck.passed;
          lastVerificationSummary = autoCheck.summary;
          sendEvent({
            type: "task_event",
            event: "verification",
            taskId,
            verification: autoCheck,
          });
        }
        sendEvent({
          type: "task_event",
          event: "final_report",
          taskId,
          report: {
            title:
              typeof currentPlanState?.title === "string"
                ? currentPlanState.title
                : "Laporan Akhir Tugas",
            summary:
              lastVerificationPassed
                ? `Seluruh file proyek (${latestFiles.map((f) => f.path).join(", ")}) telah selesai dibuat dan lolos verifikasi otomatis.`
                : `File proyek (${latestFiles.map((f) => f.path).join(", ")}) telah dibuat, namun verifikasi mendeteksi hal yang perlu ditinjau.`,
            deliverables: latestFiles.map((f) => f.path),
            toolsUsed: Array.from(taskToolsUsedSet),
            skillsUsed: Array.from(taskSkillsUsedSet),
            verificationPassed: lastVerificationPassed,
            verificationSummary: lastVerificationSummary || "Verifikasi ruang kerja selesai.",
            projectSlug,
            projectUrl,
            previewPath,
          },
        });
      }
    }

    sendEvent({ type: "done", pausedForUserInput });
  } catch (err) {
    const formatted = formatApiError(err);
    sendEvent({ type: "error", error: formatted.message });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

app.post("/api/transcribe", async (req, res) => {
  const { audioBase64, mimeType = "audio/webm" } = req.body as {
    audioBase64?: string;
    mimeType?: string;
  };

  if (
    !audioBase64 ||
    typeof audioBase64 !== "string" ||
    audioBase64.length > 12_000_000
  ) {
    res.status(400).json({ error: "Data audio tidak valid atau terlalu besar." });
    return;
  }

  const safeMime =
    typeof mimeType === "string" && mimeType.startsWith("audio/")
      ? mimeType.split(";")[0]
      : "audio/webm";

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: "gemini-3.5-flash-lite",
      input: [
        {
          type: "audio",
          mime_type: safeMime,
          data: audioBase64,
        },
        {
          type: "text",
          text: "Dengarkan dan analisis rekaman suara ini secara akurat, lalu ubah menjadi teks siap kirim dalam bahasa yang diucapkan (utamanya Bahasa Indonesia atau Inggris) dengan ejaan dan tanda baca yang rapi. Kembalikan HANYA hasil teksnya tanpa tanda kutip atau komentar pembuka. Jika benar-benar hening atau tidak ada ucapan, kembalikan string kosong.",
        },
      ],
      generation_config: { thinking_level: "minimal" },
      store: false,
    });
    const text = (interaction.output_text ?? "").trim();
    res.json({ text });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post("/api/title", async (req, res) => {
  const { message } = req.body as { message?: string };
  if (!message || !message.trim()) {
    res.json({ title: "Percakapan Baru" });
    return;
  }

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: "gemini-3.5-flash-lite",
      input: `Buat judul singkat maksimal 5 kata tanpa tanda kutip untuk topik percakapan berikut (gunakan bahasa yang sama dengan pesan):\n\n${message.slice(0, 500)}`,
      generation_config: { thinking_level: "minimal" },
      store: false,
    });
    const raw = (interaction.output_text ?? "").trim().replace(/^["']|["']$/g, "");
    const title = raw.split(/\n/)[0].slice(0, 60) || "Percakapan Baru";
    res.json({ title });
  } catch {
    res.json({ title: message.trim().slice(0, 40) || "Percakapan Baru" });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === "production";

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
