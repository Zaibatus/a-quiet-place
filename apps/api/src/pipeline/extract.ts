import { AqpError, ErrorCode } from '@aqp/shared';
import type { ExtractedArticle } from '@aqp/shared';

const BOT_UA = 'Mozilla/5.0 (compatible; AQPBot/0.1; +https://aquietplace.app/bot)';
const TIMEOUT_MS = 8_000;
const MAX_RETRIES = 2;

interface SubstackApiPost {
  title: string;
  subtitle?: string;
  post_date: string;
  canonical_url: string;
  cover_image: string | { original?: string; og?: string; large?: string; medium?: string; small?: string } | null;
  publishedBylines: Array<{ name: string }>;
  audience: string;
  body_html: string;
  wordcount?: number;
  publication?: { name: string };
}

function normalizeCoverImageUrl(
  raw: SubstackApiPost['cover_image'],
): string | undefined {
  if (!raw) return undefined;
  if (typeof raw === 'string') return upgradeCdnSize(raw);
  return upgradeCdnSize(
    raw.original ?? raw.og ?? raw.large ?? raw.medium ?? raw.small ?? '',
  ) || undefined;
}

function upgradeCdnSize(url: string): string {
  if (!url.includes('substackcdn.com')) return url;
  return url.replace(/w_\d+/, 'w_1456');
}

async function fetchWithRetry(url: string, init: RequestInit, retries = MAX_RETRIES): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    clearTimeout(timer);
    if (res.status === 429 && retries > 0) {
      await new Promise((r) => setTimeout(r, 1_000 * (MAX_RETRIES - retries + 1)));
      return fetchWithRetry(url, init, retries - 1);
    }
    return res;
  } catch (err) {
    clearTimeout(timer);
    if (retries > 0) {
      await new Promise((r) => setTimeout(r, 800));
      return fetchWithRetry(url, init, retries - 1);
    }
    throw err;
  }
}

function deriveSlug(url: string): { host: string; slug: string } | null {
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/');
    const pIdx = parts.indexOf('p');
    if (pIdx === -1 || !parts[pIdx + 1]) return null;
    return { host: u.origin, slug: parts[pIdx + 1]! };
  } catch {
    return null;
  }
}

async function extractViaApi(
  host: string,
  slug: string,
  cookie?: string,
): Promise<ExtractedArticle> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': BOT_UA,
  };
  if (cookie) headers['Cookie'] = `substack.sid=${cookie}`;

  const res = await fetchWithRetry(`${host}/api/v1/posts/${slug}`, { headers });

  if (res.status === 404) {
    throw new AqpError(ErrorCode.EXTRACTION_FAILED, `Post not found: ${host}/p/${slug}`);
  }
  if (res.status === 429) {
    throw new AqpError(ErrorCode.RATE_LIMITED, 'Substack API rate limit hit');
  }
  if (!res.ok) {
    throw new AqpError(ErrorCode.EXTRACTION_FAILED, `Substack API returned ${res.status}`);
  }

  const post = (await res.json()) as SubstackApiPost;

  if (post.audience !== 'everyone' && !cookie) {
    throw new AqpError(
      ErrorCode.PAYWALLED,
      'This post is for paid subscribers. Supply a substack.sid cookie to access it.',
    );
  }

  const coverImageUrl = normalizeCoverImageUrl(post.cover_image);

  return {
    title: post.title,
    subtitle: post.subtitle,
    byline: post.publishedBylines[0]?.name ?? 'Unknown',
    publicationName: post.publication?.name ?? new URL(host).hostname.replace('www.', ''),
    publishedAt: post.post_date,
    canonicalUrl: post.canonical_url,
    coverImageUrl,
    bodyHtml: post.body_html,
    wordcount: post.wordcount,
  };
}

async function extractViaHtml(url: string): Promise<ExtractedArticle> {
  // Dynamic import so Workers can tree-shake if environment blocks linkedom
  const { parseHTML } = await import('linkedom');
  const { Readability } = await import('@mozilla/readability');

  const res = await fetchWithRetry(url, {
    headers: { 'User-Agent': BOT_UA, Accept: 'text/html' },
  });
  if (!res.ok) {
    throw new AqpError(ErrorCode.EXTRACTION_FAILED, `HTML fetch failed: ${res.status}`);
  }

  const html = await res.text();
  const { document } = parseHTML(html);

  const reader = new Readability(document as unknown as Document);
  const article = reader.parse();
  if (!article) {
    throw new AqpError(ErrorCode.EXTRACTION_FAILED, 'Readability could not parse page');
  }

  const getMeta = (name: string) =>
    (document.querySelector(`meta[property="${name}"]`) as Element | null)?.getAttribute('content') ??
    (document.querySelector(`meta[name="${name}"]`) as Element | null)?.getAttribute('content') ??
    '';

  const canonicalUrl =
    (document.querySelector('link[rel="canonical"]') as Element | null)?.getAttribute('href') ?? url;

  return {
    title: article.title,
    byline: article.byline ?? getMeta('author') ?? 'Unknown',
    publicationName: getMeta('og:site_name') || new URL(url).hostname.replace('www.', ''),
    publishedAt: getMeta('article:published_time') || new Date().toISOString(),
    canonicalUrl,
    coverImageUrl: getMeta('og:image') || undefined,
    bodyHtml: article.content,
  };
}

export async function extract(input: {
  url: string;
  substackSessionCookie?: string;
}): Promise<ExtractedArticle> {
  const parsed = deriveSlug(input.url);

  if (parsed) {
    try {
      return await extractViaApi(parsed.host, parsed.slug, input.substackSessionCookie);
    } catch (err) {
      // Re-throw business errors; only fall through on network/parse failures
      if (err instanceof AqpError && err.code !== ErrorCode.EXTRACTION_FAILED) throw err;
      // Fall through to HTML
    }
  }

  return extractViaHtml(input.url);
}

// Scan first 3 <img> tags for a fallback hero when cover_image is null
export function scanBodyForHeroImage(bodyHtml: string): string | undefined {
  const matches = [...bodyHtml.matchAll(/<img[^>]+src="([^"]+)"/g)].slice(0, 3);
  for (const m of matches) {
    const src = m[1];
    if (!src) continue;
    const wMatch = src.match(/w_(\d+)/);
    if (wMatch && parseInt(wMatch[1]!, 10) >= 800) return upgradeCdnSize(src);
  }
  return undefined;
}
