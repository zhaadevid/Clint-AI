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

interface GraphitiStoreData {
  episodes: GraphitiEpisode[];
  nodes: GraphitiNode[];
  edges: GraphitiEdge[];
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "graphiti-memory.json");

function makeUuid(): string {
  return crypto.randomUUID();
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function scoreMatch(queryTokens: string[], targetText: string): number {
  if (queryTokens.length === 0) return 1;
  const lower = targetText.toLowerCase();
  let score = 0;
  for (const tok of queryTokens) {
    if (lower.includes(tok)) score += 1;
  }
  return score / queryTokens.length;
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
    const tmpPath = `${STORE_PATH}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf-8");
    fs.renameSync(tmpPath, STORE_PATH);
  }

  private async extractGraphEntities(
    ai: GoogleGenAI,
    name: string,
    episodeBody: string
  ): Promise<{
    entities: Array<{ name: string; entityType: string; summary: string }>;
    facts: Array<{
      source: string;
      relation: string;
      target: string;
      fact: string;
    }>;
  }> {
    try {
      const prompt = `Ekstrak entitas dan relasi fakta dari episode berikut dalam format JSON murni tanpa markdown fence:
{"entities":[{"name":"...","entityType":"Person|Organization|Project|Concept|Tool|Preference|Location","summary":"..."}],"facts":[{"source":"...","relation":"SNAKE_CASE_VERB","target":"...","fact":"kalimat fakta lengkap"}]}

Judul Episode: ${name}
Isi Episode:
${episodeBody.slice(0, 5000)}`;

      const res = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        input: prompt,
        generation_config: { thinking_level: "minimal", max_output_tokens: 2048 },
        store: false,
      });

      const raw = (res.output_text ?? "").trim();
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return { entities: [], facts: [] };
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
        .filter((e) => e.name && e.name.trim())
        .slice(0, 16)
        .map((e) => ({
          name: e.name!.trim(),
          entityType: (e.entityType || "Concept").trim(),
          summary: (e.summary || "").trim(),
        }));

      const facts = (parsed.facts ?? [])
        .filter((f) => f.source && f.relation && f.target && f.fact)
        .slice(0, 20)
        .map((f) => ({
          source: f.source!.trim(),
          relation: f.relation!.trim().toUpperCase().replace(/\s+/g, "_"),
          target: f.target!.trim(),
          fact: f.fact!.trim(),
        }));

      return { entities, facts };
    } catch {
      return { entities: [], facts: [] };
    }
  }

  async addEpisode(params: {
    ai: GoogleGenAI;
    name: string;
    episodeBody: string;
    groupId?: string;
    sourceDescription?: string;
  }) {
    const groupId = (params.groupId || "default").trim() || "default";
    const sourceDescription = (params.sourceDescription || "conversation").trim();
    const now = new Date().toISOString();
    const episodeId = makeUuid();

    const extracted = await this.extractGraphEntities(
      params.ai,
      params.name,
      params.episodeBody
    );

    const store = this.load();

    const episode: GraphitiEpisode = {
      id: episodeId,
      name: params.name.trim() || "Episode",
      content: params.episodeBody.slice(0, 12000),
      sourceDescription,
      groupId,
      createdAt: now,
    };
    store.episodes.unshift(episode);
    if (store.episodes.length > 500) {
      store.episodes = store.episodes.slice(0, 500);
    }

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
    for (const f of extracted.facts) {
      const srcKey = normalizeKey(f.source);
      const relKey = normalizeKey(f.relation);
      const tgtKey = normalizeKey(f.target);

      // Temporal invalidation for conflicting prior facts with same subject + relation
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

      const duplicate = store.edges.find(
        (e) =>
          e.invalidAt === null &&
          e.groupId === groupId &&
          normalizeKey(e.sourceNodeName) === srcKey &&
          normalizeKey(e.relation) === relKey &&
          normalizeKey(e.targetNodeName) === tgtKey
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
      }
    }

    if (store.edges.length > 2000) {
      store.edges = store.edges.slice(0, 2000);
    }
    if (store.nodes.length > 1500) {
      store.nodes = store.nodes.slice(0, 1500);
    }

    this.save(store);

    return {
      episodeId,
      groupId,
      addedEntities: extracted.entities.length,
      addedFacts: extracted.facts.length,
      invalidatedFacts: invalidatedCount,
      entities: extracted.entities,
      facts: extracted.facts,
    };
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
    const groupFilter = params.groupId?.trim();

    if (mode === "nodes") {
      const candidates = store.nodes.filter(
        (n) => !groupFilter || n.groupId === groupFilter
      );
      const ranked = candidates
        .map((n) => ({
          node: n,
          score: scoreMatch(
            tokens,
            `${n.name} ${n.entityType} ${n.summary}`
          ),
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
        .map((e) => ({
          episode: e,
          score: scoreMatch(tokens, `${e.name} ${e.content}`),
        }))
        .filter((x) => tokens.length === 0 || x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((x) => x.episode);

      return { mode, query: params.query, count: ranked.length, results: ranked };
    }

    // Hybrid facts + 1-hop entity expansion
    const candidates = store.edges.filter(
      (e) =>
        (!groupFilter || e.groupId === groupFilter) &&
        (params.includeInvalidated ? true : e.invalidAt === null)
    );

    const ranked = candidates
      .map((e) => ({
        edge: e,
        score: scoreMatch(
          tokens,
          `${e.sourceNodeName} ${e.relation} ${e.targetNodeName} ${e.fact}`
        ),
      }))
      .filter((x) => tokens.length === 0 || x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.edge);

    return { mode: "facts", query: params.query, count: ranked.length, results: ranked };
  }

  manage(params: {
    action: "list_episodes" | "delete_episode" | "stats" | "clear_group";
    episodeId?: string;
    groupId?: string;
  }) {
    const store = this.load();
    const groupFilter = params.groupId?.trim();

    if (params.action === "stats") {
      return {
        episodes: store.episodes.length,
        nodes: store.nodes.length,
        activeFacts: store.edges.filter((e) => e.invalidAt === null).length,
        historicalFacts: store.edges.filter((e) => e.invalidAt !== null).length,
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
      store.episodes = store.episodes.filter((e) => e.id !== params.episodeId);
      store.edges = store.edges.filter((e) => e.episodeId !== params.episodeId);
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

    return { error: "Aksi Graphiti tidak valid." };
  }
}

export const graphitiMemory = new GraphitiTemporalGraph();
