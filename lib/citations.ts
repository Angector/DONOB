import type { ResearchPaper } from "@/types/research";

function clean(value: string): string {
  return value.replace(/[{}]/g, "").trim();
}

export function apa7(paper: ResearchPaper): string {
  const authors = paper.authors.slice(0, 20).join(", ");
  const authorText = authors || "نویسنده نامشخص";
  const year = paper.year ? `(${paper.year}).` : "(بی‌تا).";
  const venue = paper.venue ? ` ${clean(paper.venue)}.` : "";
  const doi = paper.doi ? ` https://doi.org/${paper.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")}` : (paper.url ? ` ${paper.url}` : "");
  return `${authorText} ${year} ${clean(paper.title)}.${venue}${doi}`.replace(/\s+/g, " ").trim();
}

export function toRis(papers: ResearchPaper[]): string {
  return papers.map((p) => [
    "TY  - JOUR",
    `TI  - ${p.title}`,
    ...p.authors.map((a) => `AU  - ${a}`),
    ...(p.year ? [`PY  - ${p.year}`] : []),
    ...(p.venue ? [`JO  - ${p.venue}`] : []),
    ...(p.doi ? [`DO  - ${p.doi}`] : []),
    ...(p.url ? [`UR  - ${p.url}`] : []),
    ...(p.abstract ? [`AB  - ${p.abstract.replace(/\s+/g, " ")}`] : []),
    "ER  -"
  ].join("\n")).join("\n\n");
}

export function downloadText(filename: string, text: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
