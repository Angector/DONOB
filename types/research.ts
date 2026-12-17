export type AcademicSource = "openalex" | "crossref" | "pubmed" | "semantic_scholar";

export interface ResearchPaper {
  paperKey: string;
  title: string;
  authors: string[];
  year: number | null;
  venue: string | null;
  doi: string | null;
  abstract: string | null;
  url: string | null;
  pdfUrl: string | null;
  citationCount: number | null;
  sources: AcademicSource[];
  publicationType: string | null;
}

export interface SourceStatus {
  source: AcademicSource;
  ok: boolean;
  count: number;
  message?: string;
}

export interface AcademicSearchResponse {
  papers: ResearchPaper[];
  sourceStatus: SourceStatus[];
  query: string;
  partial: boolean;
}

export interface ResearchProject {
  id: string;
  title: string;
  description: string | null;
  field: string | null;
  created_at: string;
}
