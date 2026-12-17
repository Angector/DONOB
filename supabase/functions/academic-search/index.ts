const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

type Source = "openalex" | "crossref" | "pubmed" | "semantic_scholar";
type Paper = {
  paperKey: string; title: string; authors: string[]; year: number | null;
  venue: string | null; doi: string | null; abstract: string | null;
  url: string | null; pdfUrl: string | null; citationCount: number | null;
  sources: Source[]; publicationType: string | null;
};
type SourceResult = { source: Source; papers: Paper[]; ok: boolean; message?: string };

const ALLOWED_SOURCES: Source[] = ["openalex", "crossref", "pubmed", "semantic_scholar"];
const UA = "AcademiaAI/0.1 (academic literature discovery; respectful API usage)";

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" }
  });
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned || null;
}

function yearNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const match = value.match(/\b(18|19|20|21)\d{2}\b/);
    if (match) return Number(match[0]);
  }
  return null;
}

function cleanDoi(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  return raw.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "").toLowerCase();
}

function stripMarkup(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  return raw.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/\s+/g, " ").trim() || null;
}

function abstractFromOpenAlex(index: Record<string, number[]> | null | undefined): string | null {
  if (!index || typeof index !== "object") return null;
  const words: Array<{ position: number; word: string }> = [];
  for (const [word, positions] of Object.entries(index)) {
    if (!Array.isArray(positions)) continue;
    for (const position of positions) if (Number.isInteger(position)) words.push({ position, word });
  }
  words.sort((a, b) => a.position - b.position);
  return words.length ? words.map((item) => item.word).join(" ") : null;
}

function makeKey(doi: string | null, title: string, year: number | null): string {
  if (doi) return `doi:${doi}`;
  const normalized = title.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 170);
  return `title:${normalized}:${year ?? "na"}`;
}

async function getJson(url: URL, headers: Record<string, string> = {}): Promise<any> {
  const response = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json", ...headers },
    signal: AbortSignal.timeout(22_000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return await response.json();
}

function fromOpenAlex(record: any): Paper | null {
  const title = text(record?.title);
  if (!title) return null;
  const doi = cleanDoi(record?.doi);
  const authors = (record?.authorships ?? []).map((a: any) => text(a?.author?.display_name)).filter(Boolean);
  const venue = text(record?.primary_location?.source?.display_name);
  const year = yearNumber(record?.publication_year);
  const pdfUrl = text(record?.open_access?.oa_url);
  return {
    paperKey: makeKey(doi, title, year), title, authors, year, venue, doi,
    abstract: abstractFromOpenAlex(record?.abstract_inverted_index),
    url: text(record?.primary_location?.landing_page_url) ?? (doi ? `https://doi.org/${doi}` : text(record?.id)),
    pdfUrl, citationCount: Number.isFinite(record?.cited_by_count) ? record.cited_by_count : null,
    sources: ["openalex"], publicationType: text(record?.type)
  };
}

async function searchOpenAlex(query: string, from: number | null, to: number | null, limit: number): Promise<SourceResult> {
  const url = new URL("https://api.openalex.org/works");
  url.searchParams.set("search", query);
  url.searchParams.set("per-page", String(limit));
  url.searchParams.set("sort", "relevance_score:desc");
  url.searchParams.set("select", "id,doi,title,publication_year,authorships,primary_location,open_access,cited_by_count,abstract_inverted_index,type");
  if (from || to) {
    const start = `${from ?? 1800}-01-01`;
    const end = `${to ?? new Date().getFullYear()}-12-31`;
    url.searchParams.set("filter", `from_publication_date:${start},to_publication_date:${end}`);
  }
  const key = Deno.env.get("OPENALEX_API_KEY");
  if (key) url.searchParams.set("api_key", key);
  const data = await getJson(url);
  const papers = (data?.results ?? []).map(fromOpenAlex).filter(Boolean) as Paper[];
  return { source: "openalex", papers, ok: true };
}

function crossrefYear(record: any): number | null {
  const dates = [record?.published, record?.["published-print"], record?.["published-online"], record?.created];
  for (const date of dates) {
    const year = date?.["date-parts"]?.[0]?.[0];
    if (Number.isInteger(year)) return year;
  }
  return null;
}

function fromCrossref(record: any): Paper | null {
  const title = text(Array.isArray(record?.title) ? record.title[0] : record?.title);
  if (!title) return null;
  const doi = cleanDoi(record?.DOI);
  const authors = (record?.author ?? []).map((a: any) => [text(a?.given), text(a?.family)].filter(Boolean).join(" ")).filter(Boolean);
  const venue = text(Array.isArray(record?.["container-title"]) ? record["container-title"][0] : record?.["container-title"]);
  const year = crossrefYear(record);
  return {
    paperKey: makeKey(doi, title, year), title, authors, year, venue, doi,
    abstract: stripMarkup(record?.abstract), url: doi ? `https://doi.org/${doi}` : text(record?.URL),
    pdfUrl: null, citationCount: Number.isFinite(record?.["is-referenced-by-count"]) ? record["is-referenced-by-count"] : null,
    sources: ["crossref"], publicationType: text(record?.type)
  };
}

async function searchCrossref(query: string, from: number | null, to: number | null, limit: number): Promise<SourceResult> {
  const url = new URL("https://api.crossref.org/works");
  url.searchParams.set("query.bibliographic", query);
  url.searchParams.set("rows", String(limit));
  url.searchParams.set("select", "DOI,title,author,published,published-print,published-online,created,container-title,URL,is-referenced-by-count,abstract,type");
  if (from || to) {
    if (from) url.searchParams.set("filter", `from-pub-date:${from}-01-01`);
    if (to) url.searchParams.set("filter", `${url.searchParams.get("filter") ? `${url.searchParams.get("filter")},` : ""}until-pub-date:${to}-12-31`);
  }
  const email = Deno.env.get("CROSSREF_MAILTO");
  if (email) url.searchParams.set("mailto", email);
  const data = await getJson(url, { "User-Agent": `${UA} (${email ?? "no-contact-provided"})` });
  const papers = (data?.message?.items ?? []).map(fromCrossref).filter(Boolean) as Paper[];
  return { source: "crossref", papers, ok: true };
}

async function searchPubMed(query: string, from: number | null, to: number | null, limit: number): Promise<SourceResult> {
  const searchUrl = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi");
  searchUrl.searchParams.set("db", "pubmed");
  searchUrl.searchParams.set("term", query);
  searchUrl.searchParams.set("retmode", "json");
  searchUrl.searchParams.set("retmax", String(limit));
  searchUrl.searchParams.set("tool", "academia_ai");
  if (from || to) {
    searchUrl.searchParams.set("datetype", "pdat");
    if (from) searchUrl.searchParams.set("mindate", String(from));
    if (to) searchUrl.searchParams.set("maxdate", String(to));
  }
  const email = Deno.env.get("NCBI_EMAIL");
  if (email) searchUrl.searchParams.set("email", email);
  const apiKey = Deno.env.get("NCBI_API_KEY");
  if (apiKey) searchUrl.searchParams.set("api_key", apiKey);
  const searchData = await getJson(searchUrl);
  const ids = searchData?.esearchresult?.idlist ?? [];
  if (!ids.length) return { source: "pubmed", papers: [], ok: true };
  const summaryUrl = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi");
  summaryUrl.searchParams.set("db", "pubmed");
  summaryUrl.searchParams.set("id", ids.join(","));
  summaryUrl.searchParams.set("retmode", "json");
  summaryUrl.searchParams.set("tool", "academia_ai");
  if (email) summaryUrl.searchParams.set("email", email);
  if (apiKey) summaryUrl.searchParams.set("api_key", apiKey);
  const summary = await getJson(summaryUrl);
  const papers: Paper[] = (summary?.result?.uids ?? []).map((id: string) => {
    const record = summary.result[id];
    const title = text(record?.title);
    if (!title) return null;
    const doiEntry = (record?.articleids ?? []).find((item: any) => item?.idtype === "doi");
    const doi = cleanDoi(doiEntry?.value);
    const authors = (record?.authors ?? []).map((author: any) => text(author?.name)).filter(Boolean);
    const year = yearNumber(record?.pubdate);
    return {
      paperKey: makeKey(doi, title, year), title, authors, year,
      venue: text(record?.fulljournalname ?? record?.source), doi,
      abstract: null, url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`, pdfUrl: null,
      citationCount: Number.isFinite(record?.pmcrefcount) ? record.pmcrefcount : null,
      sources: ["pubmed"], publicationType: (record?.pubtype ?? []).map((x: any) => text(x)).filter(Boolean).join("; ") || null
    } satisfies Paper;
  }).filter(Boolean) as Paper[];
  return { source: "pubmed", papers, ok: true };
}

function fromSemanticScholar(record: any): Paper | null {
  const title = text(record?.title);
  if (!title) return null;
  const doi = cleanDoi(record?.externalIds?.DOI);
  const authors = (record?.authors ?? []).map((a: any) => text(a?.name)).filter(Boolean);
  return {
    paperKey: makeKey(doi, title, yearNumber(record?.year)), title, authors,
    year: yearNumber(record?.year), venue: text(record?.venue), doi,
    abstract: text(record?.abstract), url: text(record?.url),
    pdfUrl: text(record?.openAccessPdf?.url),
    citationCount: Number.isFinite(record?.citationCount) ? record.citationCount : null,
    sources: ["semantic_scholar"], publicationType: null
  };
}

async function searchSemanticScholar(query: string, from: number | null, to: number | null, limit: number): Promise<SourceResult> {
  const url = new URL("https://api.semanticscholar.org/graph/v1/paper/search");
  url.searchParams.set("query", query);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("fields", "title,authors,year,abstract,venue,externalIds,url,openAccessPdf,citationCount");
  if (from || to) url.searchParams.set("year", `${from ?? 1800}-${to ?? new Date().getFullYear()}`);
  const apiKey = Deno.env.get("SEMANTIC_SCHOLAR_API_KEY");
  const data = await getJson(url, apiKey ? { "x-api-key": apiKey } : {});
  return { source: "semantic_scholar", papers: (data?.data ?? []).map(fromSemanticScholar).filter(Boolean) as Paper[], ok: true };
}

function deduplicate(results: SourceResult[]): Paper[] {
  const ordered = new Map<string, Paper>();
  for (const result of results) {
    for (const paper of result.papers) {
      const existing = ordered.get(paper.paperKey);
      if (!existing) ordered.set(paper.paperKey, paper);
      else {
        existing.sources = [...new Set([...existing.sources, ...paper.sources])];
        if (!existing.abstract && paper.abstract) existing.abstract = paper.abstract;
        if (!existing.pdfUrl && paper.pdfUrl) existing.pdfUrl = paper.pdfUrl;
        if (!existing.venue && paper.venue) existing.venue = paper.venue;
        if (!existing.authors.length && paper.authors.length) existing.authors = paper.authors;
        if (existing.citationCount === null && paper.citationCount !== null) existing.citationCount = paper.citationCount;
      }
    }
  }
  return [...ordered.values()];
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  try {
    const body = await request.json();
    const query = text(body?.query);
    if (!query || query.length < 3 || query.length > 300) return jsonResponse({ error: "عبارت جست‌وجو باید بین ۳ تا ۳۰۰ نویسه باشد." }, 400);
    const sources: Source[] = Array.isArray(body?.sources) ? body.sources.filter((s: unknown): s is Source => ALLOWED_SOURCES.includes(s as Source)) : ["openalex", "crossref"];
    if (!sources.length) return jsonResponse({ error: "حداقل یک منبع علمی را انتخاب کن." }, 400);
    const limit = Math.max(1, Math.min(15, Number(body?.limit) || 10));
    const from = Number.isInteger(Number(body?.yearFrom)) && body?.yearFrom ? Number(body.yearFrom) : null;
    const to = Number.isInteger(Number(body?.yearTo)) && body?.yearTo ? Number(body.yearTo) : null;
    if ((from && (from < 1800 || from > 2200)) || (to && (to < 1800 || to > 2200)) || (from && to && from > to)) {
      return jsonResponse({ error: "بازه سال انتشار معتبر نیست." }, 400);
    }
    const jobs: Record<Source, () => Promise<SourceResult>> = {
      openalex: () => searchOpenAlex(query, from, to, limit),
      crossref: () => searchCrossref(query, from, to, limit),
      pubmed: () => searchPubMed(query, from, to, limit),
      semantic_scholar: () => searchSemanticScholar(query, from, to, limit)
    };
    const settled = await Promise.all(sources.map(async (source) => {
      try { return await jobs[source](); }
      catch (error) { return { source, papers: [], ok: false, message: error instanceof Error ? error.message : "خطای نامشخص" } satisfies SourceResult; }
    }));
    const papers = deduplicate(settled);
    return jsonResponse({
      query, papers,
      sourceStatus: settled.map((item) => ({ source: item.source, ok: item.ok, count: item.papers.length, ...(item.message ? { message: item.message } : {}) })),
      partial: settled.some((item) => !item.ok)
    });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "خطای داخلی موتور جست‌وجو" }, 500);
  }
});
