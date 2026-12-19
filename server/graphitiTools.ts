import fs from "fs";
import path from "path";
import crypto from "crypto";
import { GoogleGenAI } from "@google/genai";

export interface GraphitiEpisode {
  id: string;
  name: string;
  content: string;
  sourceDescription: string;
  groupId: string;
  createdAt: string;
  updatedAt?: string;
  conversationId?: string;
  kind?: "explicit" | "conversation";
}

export interface GraphitiNode {
  uuid: string;
  name: string;
  entityType: string;
  summary: string;
  groupId: string;
  createdAt: string;
  updatedAt: string;
}

export interface GraphitiEdge {
  uuid: string;
  sourceNodeName: string;
  targetNodeName: string;
  relation: string;
  fact: string;
  groupId: string;
  episodeId: string;
  validAt: string;
  invalidAt: string | null;
}

export interface ExtractedGraphData {
  entities: Array<{ name: string; entityType: string; summary: string }>;
  facts: Array<{
    source: string;
    relation: string;
    target: string;
    fact: string;
  }>;
}

export type GraphExtractorFn = (
  prompt: string
) => Promise<string | null>;

export interface PastChatExcerpt {
  id: string;
  title: string;
  updatedAt?: number;
  mode?: string;
  excerpt: string;
}

interface GraphitiStoreData {
  episodes: GraphitiEpisode[];
  nodes: GraphitiNode[];
  edges: GraphitiEdge[];
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "graphiti-memory.json");

const STOPWORDS = new Set([
  // Indonesian common words
  "yang", "dan", "di", "ke", "dari", "ini", "itu", "untuk", "dengan", "pada",
  "adalah", "ada", "atau", "juga", "saya", "aku", "gue", "gw", "kamu", "anda",
  "kau", "kita", "kami", "mereka", "dia", "nya", "ya", "tidak", "tak", "gak",
  "ga", "nggak", "bukan", "apa", "apakah", "siapa", "kapan", "dimana", "mana",
  "kenapa", "mengapa", "bagaimana", "gimana", "bisa", "dapat", "mau", "ingin",
  "akan", "sudah", "udah", "telah", "belum", "lagi", "sedang", "masih", "kalau",
  "jika", "bila", "karena", "jadi", "tapi", "tetapi", "namun", "atau", "oleh",
  "sebagai", "seperti", "dalam", "luar", "atas", "bawah", "sama", "hanya", "cuma",
  "saja", "aja", "dong", "deh", "sih", "nih", "tuh", "lah", "kah", "pun",
  "tolong", "coba", "mohon", "halo", "hai", "hello", "hi", "terima", "kasih",
  "makasih", "oke", "ok", "baik", "tadi", "kemarin", "barusan", "lalu",
  "sebelumnya", "chat", "obrolan", "percakapan", "ingat", "inget", "memori",
  "bahas", "dibahas", "bilang", "dibilang", "kasih", "tahu", "tau", "pernah",
  "tentang", "soal", "punya", "buat", "bikin", "terkait", "mengenai",
  // English common words
  "the", "and", "for", "that", "this", "with", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "what", "when", "where", "who", "why",
  "how", "can", "could", "would", "should", "will", "you", "your", "our",
  "they", "them", "their", "she", "him", "her", "his", "its", "about", "into",
  "out", "just", "like", "know", "tell", "remember", "recall", "chat", "previous",
  "earlier", "last", "please", "thanks", "thank", "hey", "did", "does", "done",
]);

function makeUuid(): string {
  return crypto.randomUUID();
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function normalizeMemoryGroupId(raw?: unknown): string {
  if (typeof raw !== "string") return "default";
  const cleaned = raw.trim();
  if (/^[a-zA-Z0-9_-]{4,64}$/.test(cleaned)) {
    return cleaned;
  }
  return "default";
}

function tokenize(text: string): string[] {
  const all = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const filtered = all.filter((t) => !STOPWORDS.has(t));
  return filtered.length > 0 ? Array.from(new Set(filtered)) : Array.from(new Set(all));
}

function scoreMatch(queryTokens: string[], targetText: string): number {
  if (queryTokens.length === 0) return 0;
  const lower = targetText.toLowerCase();
  let score = 0;
  for (const tok of queryTokens) {
    if (lower.includes(tok)) {
      score += tok.length >= 5 ? 1.25 : 1;
    }
  }
  return score / queryTokens.length;
}

function formatShortDate(isoOrMs: string | number | undefined): string {
  if (!isoOrMs) return "";
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return d.toISOString().slice(0, 16).replace("T", " ");
  }
}

function buildExtractionPrompt(name: string, episodeBody: string): string {
  return `Ekstrak HANYA fakta penting dan tahan lama (nama pengguna, panggilan, pekerjaan, lokasi, hobi, preferensi, gaya kerja, proyek yang sedang dikerjakan, teknologi/bahasa favorit, keputusan penting, jadwal/tanggal penting, atau detail personal/bisnis yang berguna untuk diingat di percakapan berikutnya).
Abaikan basa-basi, salam, pertanyaan umum tanpa konteks personal, dan detail sementara yang tidak relevan untuk diingat.
Jika tidak ada fakta penting yang layak disimpan, kembalikan {"entities":[],"facts":[]}.
Kembalikan JSON murni tanpa markdown fence:
{"entities":[{"name":"...","entityType":"Person|Organization|Project|Concept|Tool|Preference|Location","summary":"ringkasan singkat"}],"facts":[{"source":"...","relation":"SNAKE_CASE_VERB","target":"...","fact":"kalimat fakta lengkap dalam Bahasa Indonesia yang ringkas"}]}

Judul Episode: ${name}
Isi Episode:
${episodeBody.slice(0, 5000)}`;
}

function parseExtractedGraphJson(raw: string): ExtractedGraphData {
  const trimmed = (raw || "").trim();
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return { entities: [], facts: [] };

  try {
    const parsed = JSON.parse(jsonMatch[0]) as {
      entities?: Array<{ name?: string; entityType?: string; summary?: string }>;
      facts?: Array<{
        source?: string;
        relation?: string;
        target?: string;
        fact?: string;
      }>;
    };

    const entities = (parsed.entities ?? [])
      .filter((e) => e && typeof e.name === "string" && e.name.trim())
      .slice(0, 16)
      .map((e) => ({
        name: e.name!.trim().slice(0, 120),
        entityType: (e.entityType || "Concept").trim().slice(0, 40),
        summary: (e.summary || "").trim().slice(0, 300),
      }));

    const facts = (parsed.facts ?? [])
      .filter(
        (f) =>
          f &&
          typeof f.source === "string" &&
          typeof f.relation === "string" &&
          typeof f.target === "string" &&
          typeof f.fact === "string" &&
          f.source.trim() &&
          f.relation.trim() &&
          f.target.trim() &&
          f.fact.trim()
      )
      .slice(0, 20)
      .map((f) => ({
        source: f.source!.trim().slice(0, 120),
        relation: f.relation!
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_]+/g, "_")
          .replace(/^_+|_+$/g, "")
          .slice(0, 60) || "TERKAIT",
        target: f.target!.trim().slice(0, 160),
        fact: f.fact!.trim().slice(0, 400),
      }));

    return { entities, facts };
  } catch {
    return { entities: [], facts: [] };
  }
}

export function shouldExtractFactsFromTurn(
  userText: string,
  assistantText: string
): boolean {
  const cleanUser = (userText || "").trim();
  if (cleanUser.length < 10) return false;
  const lower = cleanUser.toLowerCase();

  // Skip pure greetings / acknowledgments
  if (
    /^(halo|hai|hello|hi|pagi|siang|sore|malam|oke|ok|okei|siap|sip|makasih|terima kasih|thanks|thank you|mantap|keren|bagus|noted|bye|dadah)[!.,?\s]*$/i.test(
      lower
    )
  ) {
    return false;
  }

  // Always extract when user shares personal info, preferences, projects, or explicit memory cues
  if (
    /\b(nama\s*(saya|ku|aku|panggilan)|panggil\s*(saya|aku|gue)|saya\s+(adalah|seorang|kerja|bekerja|tinggal|kuliah|sekolah|suka|lebih\s+suka|tidak\s+suka|benci|pakai|menggunakan|sedang\s+(bikin|buat|mengerjakan|belajar|membangun)|punya|berasal|umur|usia)|aku\s+(adalah|seorang|kerja|bekerja|tinggal|kuliah|sekolah|suka|lebih\s+suka|gak\s+suka|pakai|lagi\s+(bikin|buat|ngerjain|belajar)|punya|berasal|umur)|gue\s+(suka|tinggal|kerja|pakai|punya|lagi)|my\s+name|call\s+me|i\s+(am|work|live|like|love|prefer|hate|use|have|am\s+building)|proyek\s*(saya|ku|aku|kami)|project\s*(saya|ku|my)|aplikasi\s*(saya|ku|kami)|bisnis\s*(saya|ku|kami)|perusahaan\s*(saya|ku|kami)|favorit|hobi|ingat|simpan|catat|ulang\s+tahun|deadline|target\s*(saya|ku|kami)|tim\s*(saya|ku|kami)|klien\s*(saya|ku)|selalu\s+(gunakan|pakai|jawab|balas)|jangan\s+lupa)\b/i.test(
      lower
    )
  ) {
    return true;
  }

  // Extract on longer substantive turns that likely carry project/task context
  return cleanUser.length >= 140 && (assistantText || "").trim().length >= 80;
}

class GraphitiTemporalGraph {
  private load(): GraphitiStoreData {
    try {
      if (!fs.existsSync(STORE_PATH)) {
        return { episodes: [], nodes: [], edges: [] };
      }
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      const parsed = JSON.parse(raw) as Partial<GraphitiStoreData>;
      return {
        episodes: Array.isArray(parsed.episodes) ? parsed.episodes : [],
        nodes: Array.isArray(parsed.nodes) ? parsed.nodes : [],
        edges: Array.isArray(parsed.edges) ? parsed.edges : [],
      };
    } catch {
      return { episodes: [], nodes: [], edges: [] };
    }
  }

  private save(store: GraphitiStoreData): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.${Date.now()}.${crypto.randomUUID().slice(0, 8)}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf-8");
    fs.renameSync(tmpPath, STORE_PATH);
  }

  private async extractGraphEntities(
    name: string,
    episodeBody: string,
    ai?: GoogleGenAI | null,
    extractFn?: GraphExtractorFn
  ): Promise<ExtractedGraphData> {
    const prompt = buildExtractionPrompt(name, episodeBody);

    if (ai) {
      try {
        const res = await ai.interactions.create({
          model: "gemini-3.5-flash-lite",
          input: prompt,
          generation_config: { thinking_level: "minimal", max_output_tokens: 1536 },
          store: false,
        });
        const parsed = parseExtractedGraphJson(res.output_text ?? "");
        if (parsed.entities.length > 0 || parsed.facts.length > 0 || !extractFn) {
          return parsed;
        }
      } catch {
        // Fall through to extractFn if available
      }
    }

    if (extractFn) {
      try {
        const raw = await extractFn(prompt);
        if (raw) {
          return parseExtractedGraphJson(raw);
        }
      } catch {
        // Ignore extraction errors
      }
    }

    return { entities: [], facts: [] };
  }

  private mergeExtractedIntoStore(
    store: GraphitiStoreData,
    extracted: ExtractedGraphData,
    episodeId: string,
    groupId: string,
    now: string
  ): { invalidatedCount: number; addedFacts: number } {
    for (const ent of extracted.entities) {
      const key = normalizeKey(ent.name);
      const existing = store.nodes.find(
        (n) => normalizeKey(n.name) === key && n.groupId === groupId
      );
      if (existing) {
        if (ent.summary && !existing.summary.includes(ent.summary)) {
          existing.summary = [existing.summary, ent.summary]
            .filter(Boolean)
            .join(" | ")
            .slice(0, 1000);
        }
        existing.updatedAt = now;
      } else {
        store.nodes.push({
          uuid: makeUuid(),
          name: ent.name,
          entityType: ent.entityType,
          summary: ent.summary,
          groupId,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    let invalidatedCount = 0;
    let addedFacts = 0;
    for (const f of extracted.facts) {
      const srcKey = normalizeKey(f.source);
      const relKey = normalizeKey(f.relation);
      const tgtKey = normalizeKey(f.target);
      const factKey = normalizeKey(f.fact);

      // Avoid invalidating additive relations (like LIKES, WORKS_ON, HAS_NOTE)
      const isSingleValuedRelation =
        /^(IS_NAMED|BERNAMA|NAMA|CALLED|DIPANGGIL|LIVES_IN|TINGGAL_DI|LOCATED_IN|WORKS_AS|BEKERJA_SEBAGAI|AGE|BERUSIA|BERUMUR|ROLE|JABATAN|CURRENT_CITY|KOTA|PREFERRED_LANGUAGE|BAHASA_UTAMA|BIRTHDAY|ULANG_TAHUN|EMAIL)$/.test(
          f.relation
        );

      if (isSingleValuedRelation) {
        for (const edge of store.edges) {
          if (
            edge.invalidAt === null &&
            edge.groupId === groupId &&
            normalizeKey(edge.sourceNodeName) === srcKey &&
            normalizeKey(edge.relation) === relKey &&
            normalizeKey(edge.targetNodeName) !== tgtKey
          ) {
            edge.invalidAt = now;
            invalidatedCount++;
          }
        }
      }

      const duplicate = store.edges.find(
        (e) =>
          e.invalidAt === null &&
          e.groupId === groupId &&
          (normalizeKey(e.fact) === factKey ||
            (normalizeKey(e.sourceNodeName) === srcKey &&
              normalizeKey(e.relation) === relKey &&
              normalizeKey(e.targetNodeName) === tgtKey))
      );

      if (!duplicate) {
        store.edges.unshift({
          uuid: makeUuid(),
          sourceNodeName: f.source,
          targetNodeName: f.target,
          relation: f.relation,
          fact: f.fact,
          groupId,
          episodeId,
          validAt: now,
          invalidAt: null,
        });
        addedFacts++;
      }
    }

    if (store.edges.length > 2000) {
      store.edges = store.edges.slice(0, 2000);
    }
    if (store.nodes.length > 1500) {
      store.nodes = store.nodes.slice(0, 1500);
    }

    return { invalidatedCount, addedFacts };
  }

  async addEpisode(params: {
    ai?: GoogleGenAI | null;
    extractFn?: GraphExtractorFn;
    name: string;
    episodeBody: string;
    groupId?: string;
    sourceDescription?: string;
    conversationId?: string;
    kind?: "explicit" | "conversation";
  }) {
    const groupId = normalizeMemoryGroupId(params.groupId);
    const sourceDescription = (params.sourceDescription || "conversation").trim();
    const cleanBody = (params.episodeBody || "").trim().slice(0, 12000);
    const cleanName = (params.name || "Catatan").trim().slice(0, 160) || "Catatan";
    const now = new Date().toISOString();
    const episodeId = makeUuid();
    const kind = params.kind || "explicit";

    const extracted = await this.extractGraphEntities(
      cleanName,
      cleanBody,
      params.ai,
      params.extractFn
    );

    // For explicit memory saves, always keep at least one searchable fact even if LLM extraction returned empty
    if (kind === "explicit" && extracted.facts.length === 0 && cleanBody.length > 0) {
      extracted.facts.push({
        source: "Pengguna",
        relation: "CATATAN",
        target: cleanName,
        fact: cleanBody.replace(/\s+/g, " ").slice(0, 400),
      });
    }

    const store = this.load();

    const episode: GraphitiEpisode = {
      id: episodeId,
      name: cleanName,
      content: cleanBody,
      sourceDescription,
      groupId,
      createdAt: now,
      updatedAt: now,
      conversationId: params.conversationId?.trim() || undefined,
      kind,
    };
    store.episodes.unshift(episode);
    if (store.episodes.length > 500) {
      store.episodes = store.episodes.slice(0, 500);
    }

    const { invalidatedCount, addedFacts } = this.mergeExtractedIntoStore(
      store,
      extracted,
      episodeId,
      groupId,
      now
    );

    this.save(store);

    return {
      episodeId,
      groupId,
      addedEntities: extracted.entities.length,
      addedFacts,
      invalidatedFacts: invalidatedCount,
      entities: extracted.entities,
      facts: extracted.facts,
    };
  }

  /**
   * Fast synchronous upsert (< 2ms) of a conversation snapshot so follow-up new chats
   * immediately see the exchange without delaying streaming responses.
   */
  upsertConversationEpisode(params: {
    conversationId?: string;
    title?: string;
    userText: string;
    assistantText: string;
    groupId?: string;
    mode?: string;
  }): { episodeId: string } | null {
    const cleanUser = (params.userText || "").replace(/\s+/g, " ").trim();
    const cleanAssistant = (params.assistantText || "").replace(/\s+/g, " ").trim();
    if (!cleanUser && !cleanAssistant) return null;

    const groupId = normalizeMemoryGroupId(params.groupId);
    const convId = params.conversationId?.trim() || undefined;
    const now = new Date().toISOString();
    const turnBlock = [
      cleanUser ? `Pengguna: ${cleanUser.slice(0, 500)}` : "",
      cleanAssistant ? `Asisten: ${cleanAssistant.slice(0, 500)}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const store = this.load();
    const existingIdx = convId
      ? store.episodes.findIndex(
          (e) =>
            e.groupId === groupId &&
            e.conversationId === convId &&
            e.kind === "conversation"
        )
      : -1;

    const cleanTitle = (params.title || cleanUser.slice(0, 60) || "Percakapan")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);

    if (existingIdx >= 0) {
      const existing = store.episodes[existingIdx];
      const combined = `${existing.content}\n---\n${turnBlock}`;
      let nextContent = combined;
      if (combined.length > 4200) {
        // Keep the opening exchange (often states names/goals) plus the newest exchanges
        const segments = combined.split("\n---\n");
        const head = segments[0] || "";
        const tailSegments: string[] = [];
        let tailLen = 0;
        const budget = Math.max(1200, 4000 - head.length);
        for (let i = segments.length - 1; i >= 1; i--) {
          const seg = segments[i];
          if (tailLen + seg.length + 5 > budget && tailSegments.length > 0) break;
          tailSegments.unshift(seg);
          tailLen += seg.length + 5;
        }
        nextContent = [head, ...tailSegments].filter(Boolean).join("\n---\n");
      }

      const updated: GraphitiEpisode = {
        ...existing,
        name:
          existing.name && existing.name !== "Sesi Baru" && existing.name !== "Percakapan"
            ? cleanTitle || existing.name
            : cleanTitle,
        content: nextContent.slice(0, 4500),
        updatedAt: now,
        sourceDescription: params.mode === "task" ? "task" : "conversation",
      };
      store.episodes.splice(existingIdx, 1);
      store.episodes.unshift(updated);
      this.save(store);
      return { episodeId: updated.id };
    }

    const episodeId = makeUuid();
    store.episodes.unshift({
      id: episodeId,
      name: cleanTitle,
      content: turnBlock.slice(0, 4500),
      sourceDescription: params.mode === "task" ? "task" : "conversation",
      groupId,
      createdAt: now,
      updatedAt: now,
      conversationId: convId,
      kind: "conversation",
    });

    if (store.episodes.length > 500) {
      store.episodes = store.episodes.slice(0, 500);
    }
    this.save(store);
    return { episodeId };
  }

  /**
   * Background fact/entity extraction attached to an already-saved episode.
   */
  async extractAndAttachFacts(params: {
    episodeId: string;
    name: string;
    episodeBody: string;
    groupId?: string;
    ai?: GoogleGenAI | null;
    extractFn?: GraphExtractorFn;
  }): Promise<void> {
    if (!params.ai && !params.extractFn) return;
    const groupId = normalizeMemoryGroupId(params.groupId);
    const extracted = await this.extractGraphEntities(
      params.name,
      params.episodeBody,
      params.ai,
      params.extractFn
    );
    if (extracted.entities.length === 0 && extracted.facts.length === 0) return;

    const store = this.load();
    const stillExists = store.episodes.some(
      (e) => e.id === params.episodeId && e.groupId === groupId
    );
    if (!stillExists) return;

    this.mergeExtractedIntoStore(
      store,
      extracted,
      params.episodeId,
      groupId,
      new Date().toISOString()
    );
    this.save(store);
  }

  /**
   * Builds a compact, deduplicated memory context block (< ~4500 chars) combining:
   * 1. User preferred name
   * 2. Relevant & recent extracted long-term facts
   * 3. Relevant & recent other conversations (merging server episodes + client localStorage excerpts)
   */
  buildMemoryPrompt(params: {
    query: string;
    groupId?: string;
    excludeConversationId?: string;
    pastChats?: PastChatExcerpt[];
    userName?: string;
  }): string {
    const groupId = normalizeMemoryGroupId(params.groupId);
    const excludeId = params.excludeConversationId?.trim() || "";
    const tokens = tokenize(params.query || "");
    const store = this.load();

    const activeEdges = store.edges.filter(
      (e) => e.groupId === groupId && e.invalidAt === null
    );

    // Pick top relevant facts + top recent facts (up to 12 total)
    const scoredFacts = activeEdges.map((edge, idx) => ({
      edge,
      match: scoreMatch(
        tokens,
        `${edge.sourceNodeName} ${edge.relation} ${edge.targetNodeName} ${edge.fact}`
      ),
      recency: Math.max(0, 1 - idx * 0.03),
    }));

    const rawQuery = (params.query || "").trim();
    const explicitCrossChatRef =
      /\b(ingat|inget|kemarin|kemaren|sebelumnya|lalu|tadi\s+di\s+chat|chat\s+(lain|sebelumnya|kemarin|lama)|obrolan\s+(lain|sebelumnya)|percakapan\s+(lain|sebelumnya)|topik\s+lain|proyek\s+(tadi|kemarin|sebelumnya)|pernah\s+(saya|aku|ku|kita)\s+(bahas|bilang|tanya)|memori|preferensi\s+(saya|ku|aku))\b/i.test(
        rawQuery
      );

    const selectedFacts: GraphitiEdge[] = [];
    const seenFactIds = new Set<string>();
    for (const item of [...scoredFacts].sort((a, b) => b.match - a.match || b.recency - a.recency)) {
      if (selectedFacts.length >= (explicitCrossChatRef ? 6 : 3)) break;
      if (item.match >= (explicitCrossChatRef ? 0.2 : 0.45)) {
        selectedFacts.push(item.edge);
        seenFactIds.add(item.edge.uuid);
      }
    }
    if (explicitCrossChatRef) {
      for (const item of scoredFacts) {
        if (selectedFacts.length >= 8) break;
        if (!seenFactIds.has(item.edge.uuid)) {
          selectedFacts.push(item.edge);
          seenFactIds.add(item.edge.uuid);
        }
      }
    }

    // Merge server conversation/explicit episodes with client-supplied pastChats, deduped by conversationId
    interface CandidateChat {
      key: string;
      title: string;
      timestamp: number;
      excerpt: string;
      isExplicit: boolean;
    }

    const candidatesMap = new Map<string, CandidateChat>();

    for (const ep of store.episodes) {
      if (ep.groupId !== groupId) continue;
      if (excludeId && ep.conversationId && ep.conversationId === excludeId) continue;
      const isExplicit = ep.kind !== "conversation";
      const key = ep.conversationId ? `conv:${ep.conversationId}` : `ep:${ep.id}`;
      const ts = new Date(ep.updatedAt || ep.createdAt).getTime() || 0;
      candidatesMap.set(key, {
        key,
        title: ep.name,
        timestamp: ts,
        excerpt: ep.content.slice(0, isExplicit ? 450 : 750),
        isExplicit,
      });
    }

    for (const chat of params.pastChats || []) {
      if (!chat || typeof chat.id !== "string" || !chat.id.trim()) continue;
      if (excludeId && chat.id.trim() === excludeId) continue;
      const excerpt = (chat.excerpt || "").trim();
      if (!excerpt) continue;
      const key = `conv:${chat.id.trim()}`;
      const existing = candidatesMap.get(key);
      const ts = typeof chat.updatedAt === "number" ? chat.updatedAt : 0;
      if (!existing || ts > existing.timestamp || excerpt.length > existing.excerpt.length) {
        candidatesMap.set(key, {
          key,
          title: (chat.title || "Percakapan sebelumnya").trim().slice(0, 120),
          timestamp: Math.max(ts, existing?.timestamp || 0),
          excerpt: excerpt.slice(0, 850),
          isExplicit: false,
        });
      }
    }

    const allCandidates = Array.from(candidatesMap.values()).sort(
      (a, b) => b.timestamp - a.timestamp
    );

    const scoredChats = allCandidates.map((chat, idx) => ({
      chat,
      match: scoreMatch(tokens, `${chat.title} ${chat.excerpt}`),
      recency: Math.max(0, 1 - idx * 0.05),
    }));

    const selectedChats: CandidateChat[] = [];
    const seenChatKeys = new Set<string>();
    const minChatMatch = explicitCrossChatRef ? 0.15 : 0.45;
    const maxMatchedChats = explicitCrossChatRef ? 3 : 2;
    for (const item of [...scoredChats].sort((a, b) => b.match - a.match || b.recency - a.recency)) {
      if (selectedChats.length >= maxMatchedChats) break;
      if (item.match >= minChatMatch) {
        selectedChats.push(item.chat);
        seenChatKeys.add(item.chat.key);
      }
    }
    if (explicitCrossChatRef || !rawQuery) {
      for (const item of scoredChats) {
        if (selectedChats.length >= 4) break;
        if (!seenChatKeys.has(item.chat.key)) {
          selectedChats.push(item.chat);
          seenChatKeys.add(item.chat.key);
        }
      }
    }

    const cleanUserName =
      typeof params.userName === "string" &&
      params.userName.trim() &&
      params.userName.trim().toLowerCase() !== "pengguna"
        ? params.userName.trim().slice(0, 80)
        : "";

    if (!cleanUserName && selectedFacts.length === 0 && selectedChats.length === 0) {
      return "";
    }

    const sections: string[] = [];
    sections.push(
      "REFERENSI LATAR BELAKANG DIAM-DIAM (OPSIONAL): DILARANG sering-sering mengungkit, menyinggung, atau membahas topik dari halaman/sesi chat lain. Hanya rujuk riwayat chat lain jika pengguna sendiri secara eksplisit menanyakannya atau benar-benar krusial untuk menjawab pertanyaan saat ini. Fokus utama 100% pada percakapan sekarang."
    );

    if (cleanUserName) {
      sections.push(`Nama panggilan pengguna: ${cleanUserName}`);
    }

    if (selectedFacts.length > 0) {
      const factLines = selectedFacts.map((f) => `- ${f.fact}`);
      sections.push(`Fakta & preferensi tersimpan:\n${factLines.join("\n")}`);
    }

    if (selectedChats.length > 0) {
      let charBudget = 2800;
      const chatLines: string[] = [];
      for (const c of selectedChats) {
        const dateStr = formatShortDate(c.timestamp);
        const header = dateStr ? `• ${c.title} (${dateStr})` : `• ${c.title}`;
        const body = c.excerpt.replace(/\n{3,}/g, "\n").trim();
        const entry = `${header}\n  ${body.replace(/\n/g, "\n  ")}`;
        if (entry.length > charBudget && chatLines.length > 0) break;
        chatLines.push(entry.slice(0, Math.min(entry.length, charBudget)));
        charBudget -= Math.min(entry.length, charBudget) + 2;
        if (charBudget < 120) break;
      }
      if (chatLines.length > 0) {
        sections.push(`Ringkasan chat/catatan sebelumnya:\n${chatLines.join("\n")}`);
      }
    }

    return sections.join("\n\n").slice(0, 4600);
  }

  search(params: {
    query: string;
    mode?: "facts" | "nodes" | "episodes";
    groupId?: string;
    includeInvalidated?: boolean;
    limit?: number;
  }) {
    const store = this.load();
    const mode = params.mode || "facts";
    const tokens = tokenize(params.query || "");
    const limit = Math.min(Math.max(params.limit ?? 10, 1), 30);
    const groupFilter = params.groupId?.trim()
      ? normalizeMemoryGroupId(params.groupId)
      : undefined;

    if (mode === "nodes") {
      const candidates = store.nodes.filter(
        (n) => !groupFilter || n.groupId === groupFilter
      );
      const ranked = candidates
        .map((n, idx) => ({
          node: n,
          score: tokens.length === 0 ? 1 - idx * 0.001 : scoreMatch(tokens, `${n.name} ${n.entityType} ${n.summary}`),
        }))
        .filter((x) => tokens.length === 0 || x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((x) => x.node);

      return { mode, query: params.query, count: ranked.length, results: ranked };
    }

    if (mode === "episodes") {
      const candidates = store.episodes.filter(
        (e) => !groupFilter || e.groupId === groupFilter
      );
      const ranked = candidates
        .map((e, idx) => ({
          episode: e,
          score: tokens.length === 0 ? 1 - idx * 0.001 : scoreMatch(tokens, `${e.name} ${e.content}`),
        }))
        .filter((x) => tokens.length === 0 || x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((x) => x.episode);

      return { mode, query: params.query, count: ranked.length, results: ranked };
    }

    const candidates = store.edges.filter(
      (e) =>
        (!groupFilter || e.groupId === groupFilter) &&
        (params.includeInvalidated ? true : e.invalidAt === null)
    );

    const ranked = candidates
      .map((e, idx) => ({
        edge: e,
        score:
          tokens.length === 0
            ? 1 - idx * 0.001
            : scoreMatch(
                tokens,
                `${e.sourceNodeName} ${e.relation} ${e.targetNodeName} ${e.fact}`
              ),
      }))
      .filter((x) => tokens.length === 0 || x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.edge);

    // Include matching episodes when facts alone yield few hits
    let relatedEpisodes: Array<{
      id: string;
      name: string;
      content: string;
      updatedAt: string;
    }> = [];
    if (ranked.length < 3) {
      relatedEpisodes = store.episodes
        .filter((e) => !groupFilter || e.groupId === groupFilter)
        .map((e, idx) => ({
          ep: e,
          score: tokens.length === 0 ? 1 - idx * 0.001 : scoreMatch(tokens, `${e.name} ${e.content}`),
        }))
        .filter((x) => tokens.length === 0 || x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
        .map((x) => ({
          id: x.ep.id,
          name: x.ep.name,
          content: x.ep.content.slice(0, 1200),
          updatedAt: x.ep.updatedAt || x.ep.createdAt,
        }));
    }

    return {
      mode: "facts",
      query: params.query,
      count: ranked.length + relatedEpisodes.length,
      results: ranked,
      ...(relatedEpisodes.length > 0 ? { relatedEpisodes } : {}),
    };
  }

  getSummary(rawGroupId?: string) {
    const groupId = normalizeMemoryGroupId(rawGroupId);
    const store = this.load();
    const facts = store.edges
      .filter((e) => e.groupId === groupId && e.invalidAt === null)
      .slice(0, 40)
      .map((e) => ({
        id: e.uuid,
        fact: e.fact,
        source: e.sourceNodeName,
        relation: e.relation,
        target: e.targetNodeName,
        validAt: e.validAt,
      }));
    const episodes = store.episodes
      .filter((e) => e.groupId === groupId)
      .slice(0, 30)
      .map((e) => ({
        id: e.id,
        name: e.name,
        preview: e.content.replace(/\s+/g, " ").trim().slice(0, 180),
        kind: e.kind || "explicit",
        conversationId: e.conversationId,
        updatedAt: e.updatedAt || e.createdAt,
      }));
    return {
      stats: {
        facts: store.edges.filter((e) => e.groupId === groupId && e.invalidAt === null).length,
        episodes: store.episodes.filter((e) => e.groupId === groupId).length,
      },
      facts,
      episodes,
    };
  }

  deleteFact(factId: string, rawGroupId?: string): { deleted: number } {
    const groupId = normalizeMemoryGroupId(rawGroupId);
    const store = this.load();
    const before = store.edges.length;
    store.edges = store.edges.filter(
      (e) => !(e.uuid === factId && e.groupId === groupId)
    );
    const deleted = before - store.edges.length;
    if (deleted > 0) this.save(store);
    return { deleted };
  }

  updateConversationTitle(
    conversationId: string,
    title: string,
    rawGroupId?: string
  ): boolean {
    const cleanConvId = (conversationId || "").trim();
    const cleanTitle = (title || "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!cleanConvId || !cleanTitle) return false;
    const groupId = normalizeMemoryGroupId(rawGroupId);
    const store = this.load();
    const target = store.episodes.find(
      (e) =>
        e.groupId === groupId &&
        e.conversationId === cleanConvId &&
        e.kind === "conversation"
    );
    if (!target || target.name === cleanTitle) return false;
    target.name = cleanTitle;
    this.save(store);
    return true;
  }

  deleteByConversationId(conversationId: string, rawGroupId?: string): { deleted: number } {
    const groupId = normalizeMemoryGroupId(rawGroupId);
    const cleanConvId = (conversationId || "").trim();
    if (!cleanConvId) return { deleted: 0 };
    const store = this.load();
    const removedIds = new Set(
      store.episodes
        .filter((e) => e.groupId === groupId && e.conversationId === cleanConvId)
        .map((e) => e.id)
    );
    if (removedIds.size === 0) return { deleted: 0 };
    store.episodes = store.episodes.filter((e) => !removedIds.has(e.id));
    store.edges = store.edges.filter(
      (e) => !(e.groupId === groupId && removedIds.has(e.episodeId))
    );
    this.save(store);
    return { deleted: removedIds.size };
  }

  manage(params: {
    action: "list_episodes" | "delete_episode" | "stats" | "clear_group";
    episodeId?: string;
    groupId?: string;
  }) {
    const store = this.load();
    const groupFilter = params.groupId?.trim()
      ? normalizeMemoryGroupId(params.groupId)
      : undefined;

    if (params.action === "stats") {
      return {
        episodes: store.episodes.filter((e) => !groupFilter || e.groupId === groupFilter).length,
        nodes: store.nodes.filter((n) => !groupFilter || n.groupId === groupFilter).length,
        activeFacts: store.edges.filter(
          (e) => (!groupFilter || e.groupId === groupFilter) && e.invalidAt === null
        ).length,
        historicalFacts: store.edges.filter(
          (e) => (!groupFilter || e.groupId === groupFilter) && e.invalidAt !== null
        ).length,
      };
    }

    if (params.action === "list_episodes") {
      const list = store.episodes
        .filter((e) => !groupFilter || e.groupId === groupFilter)
        .slice(0, 20);
      return { count: list.length, episodes: list };
    }

    if (params.action === "delete_episode" && params.episodeId) {
      const before = store.episodes.length;
      store.episodes = store.episodes.filter(
        (e) => !(e.id === params.episodeId && (!groupFilter || e.groupId === groupFilter))
      );
      store.edges = store.edges.filter(
        (e) => !(e.episodeId === params.episodeId && (!groupFilter || e.groupId === groupFilter))
      );
      this.save(store);
      return { deleted: before - store.episodes.length };
    }

    if (params.action === "clear_group") {
      const targetGroup = groupFilter || "default";
      store.episodes = store.episodes.filter((e) => e.groupId !== targetGroup);
      store.nodes = store.nodes.filter((n) => n.groupId !== targetGroup);
      store.edges = store.edges.filter((e) => e.groupId !== targetGroup);
      this.save(store);
      return { clearedGroup: targetGroup };
    }

    return { error: "Aksi memori tidak valid." };
  }
}

export const graphitiMemory = new GraphitiTemporalGraph();
