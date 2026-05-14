export type JobStatus = 'queued' | 'running' | 'sent' | 'bounced' | 'failed';

export interface JobResponse {
  jobId: string;
  status: JobStatus;
  error?: string;
  articleTitle?: string;
  finishedAt?: string;
}

export interface MeResponse {
  id: string;
  kindleEmail: string | null;
  senderApprovedAt: string | null;
}

export interface ExtractedArticle {
  title: string;
  subtitle?: string;
  byline: string;
  publicationName: string;
  publishedAt: string;
  canonicalUrl: string;
  coverImageUrl?: string;
  bodyHtml: string;
  wordcount?: number;
}
