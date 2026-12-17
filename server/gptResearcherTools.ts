import { GoogleGenAI } from "@google/genai";

export interface ResearcherSearchItem {
  title: string;
  url: string;
  snippet: string;
}

export interface ResearcherScrapeItem {
  engine: string;
  url: string;
  title: string;
  description: string;
  content: string;
}

export interface ResearcherSessionCache {
  topic: string;
  updatedAt: string;
  subQueries: string[];
  sources: Array<{ title: string; url: string; excerpt: string }>;
}

let lastResearchCache: ResearcherSessionCache | null = null;

async function planSubQueries(
  ai: GoogleGenAI | null,
  topic: string,
  mode: "deep_research" | "quick_search"
): Promise<string[]> {
  if (!ai) return [topic];
  const count = mode === "deep_research" ? 3 : 2;
  try {
    const res = await ai.interactions.create({
      model: "gemini-3.5-flash-lite",
      input: `Buat ${count} kueri pencarian web yang singkat, padat, dan saling melengkapi untuk meneliti topik berikut secara mendalam. Kembalikan HANYA JSON array string tanpa penjelasan lain.

Topik: ${topic}`,
      generation_config: { thinking_level: "minimal", max_output_tokens: 512 },
      store: false,
    });

    const raw = (res.output_text ?? "").trim();
    const match = raw.match(/\[[\s\S]*\]/);
    if (match) {
      const parsed = JSON.parse(match[0]) as unknown[];
      const queries = parsed
        .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, count);
      if (queries.length > 0) return queries;
    }
  } catch {
    // Fallback to original topic
  }
  return [topic];
}

export async function runGptResearcher(params: {
  ai: GoogleGenAI | null;
  topic: string;
  mode?: "deep_research" | "quick_search";
  reportType?: "research_report" | "outline_report" | "subtopic_report";
  performWebSearch: (
    query: string,
    deep: boolean
  ) => Promise<{
    engine: string;
    query: string;
    results: ResearcherSearchItem[];
  }>;
  performScrapeApp: (url: string) => Promise<ResearcherScrapeItem>;
  onStage?: (stageLabel: string, sources?: Array<{ title: string; url: string }>) => void;
}) {
  const mode = params.mode || "deep_research";
  const reportType = params.reportType || "research_report";
  const topic = params.topic.trim();

  // 1. Planner agent generates complementary sub-queries
  params.onStage?.(`Merencanakan sub-topik riset untuk ${topic}`);
  const subQueries = await planSubQueries(params.ai, topic, mode);

  // 2. Parallel web searches
  params.onStage?.(`Menelusuri ${subQueries.length} sudut pencarian: ${subQueries[0]}`);
  const searchBatch = await Promise.allSettled(
    subQueries.map((q) => params.performWebSearch(q, mode === "deep_research"))
  );

  const uniqueByUrl = new Map<string, ResearcherSearchItem>();
  for (const item of searchBatch) {
    if (item.status === "fulfilled") {
      for (const res of item.value.results) {
        if (res.url && !uniqueByUrl.has(res.url)) {
          uniqueByUrl.set(res.url, res);
        }
      }
    }
  }

  const allCandidates = Array.from(uniqueByUrl.values());
  const scrapeLimit = mode === "deep_research" ? 4 : 2;
  const targetsToScrape = allCandidates.slice(0, scrapeLimit);

  // 3. Parallel full-page scraping of top sources
  if (targetsToScrape.length > 0) {
    params.onStage?.(
      `Membaca mendalam ${targetsToScrape.length} sumber utama`,
      targetsToScrape.map((s) => ({ title: s.title, url: s.url }))
    );
  }

  const scrapeBatch = await Promise.allSettled(
    targetsToScrape.map((src) => params.performScrapeApp(src.url))
  );

  const scrapedByUrl = new Map<string, ResearcherScrapeItem>();
  for (let i = 0; i < scrapeBatch.length; i++) {
    const res = scrapeBatch[i];
    if (res.status === "fulfilled") {
      const requestedUrl = targetsToScrape[i]?.url;
      if (requestedUrl) {
        scrapedByUrl.set(requestedUrl, res.value);
      }
      if (res.value.url) {
        scrapedByUrl.set(res.value.url, res.value);
      }
    }
  }

  const curatedSources = allCandidates.slice(0, 8).map((item) => {
    const scraped = scrapedByUrl.get(item.url);
    const body = scraped?.content || item.snippet || "";
    return {
      title: scraped?.title || item.title,
      url: item.url,
      excerpt: body.slice(0, mode === "deep_research" ? 3200 : 1400),
    };
  });

  lastResearchCache = {
    topic,
    updatedAt: new Date().toISOString(),
    subQueries,
    sources: curatedSources,
  };

  return {
    topic,
    mode,
    reportType,
    subQueries,
    sourceCount: curatedSources.length,
    sources: curatedSources,
  };
}

export function getLastGptResearcherSources(topic?: string) {
  if (!lastResearchCache) {
    return {
      found: false,
      note: "Belum ada sesi riset mendalam sebelumnya.",
      sources: [],
    };
  }
  return {
    found: true,
    topic: topic || lastResearchCache.topic,
    updatedAt: lastResearchCache.updatedAt,
    subQueries: lastResearchCache.subQueries,
    sources: lastResearchCache.sources,
  };
}
