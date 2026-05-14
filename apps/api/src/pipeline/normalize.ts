import { parseHTML } from 'linkedom';

export interface NormalizedArticle {
  bodyHtml: string;
  images: Array<{ filename: string; url: string }>;
}

const STRIP_SELECTORS = [
  '.subscription-widget-wrap',
  '.button-wrapper',
  '.share-dialog',
  '.poll-embed',
  '.comments-link',
  '.like-button-container',
  '[class*="paywall"]',
  '.subscribe-widget',
  '.post-footer',
];

// linkedom doesn't export its Element type; use a minimal duck-typed interface
interface LDElement {
  remove(): void;
  removeAttribute(name: string): void;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  querySelectorAll(sel: string): Iterable<LDElement>;
  querySelector(sel: string): LDElement | null;
  insertAdjacentHTML(pos: string, html: string): void;
  get parentElement(): LDElement | null;
  get textContent(): string | null;
  set outerHTML(v: string);
  get innerHTML(): string;
}

export function normalize(bodyHtml: string): NormalizedArticle {
  const { document } = parseHTML(`<html><body>${bodyHtml}</body></html>`);
  const body = document.querySelector('body') as unknown as LDElement;

  // Strip UI widgets
  for (const sel of STRIP_SELECTORS) {
    for (const el of body.querySelectorAll(sel)) {
      el.remove();
    }
  }

  // Remove all style="" attributes (they fight Kindle typography)
  for (const el of body.querySelectorAll('[style]')) {
    el.removeAttribute('style');
  }

  // Rewrite footnotes
  rewriteFootnotes(body);

  // Replace YouTube/Vimeo iframes
  replaceVideoEmbeds(body);

  // Downgrade Twitter embeds
  rewriteTweetEmbeds(body);

  // Collect and register images
  const images = collectImages(body);

  return { bodyHtml: body.innerHTML, images };
}

function rewriteFootnotes(body: LDElement) {
  for (const el of body.querySelectorAll('a.footnote-anchor')) {
    const href = el.getAttribute('href') ?? '';
    const id = el.getAttribute('id') ?? '';
    const m = href.match(/footnote-(\d+)/) ?? id.match(/footnote-anchor-(\d+)/);
    if (!m || !m[1]) continue;
    const n = m[1];
    el.setAttribute('href', `#fn-${n}`);
    el.setAttribute('id', `fnref-${n}`);
  }

  const postIdRe = /footnote-(\d+)-\S+/;
  for (const el of body.querySelectorAll('[id]')) {
    const id = el.getAttribute('id') ?? '';
    const m = id.match(postIdRe);
    if (m && m[1]) el.setAttribute('id', `fn-${m[1]}`);
  }
}

function replaceVideoEmbeds(body: LDElement) {
  for (const iframe of body.querySelectorAll('iframe')) {
    const src = iframe.getAttribute('src') ?? '';
    const ytMatch = src.match(/youtube\.com\/embed\/([A-Za-z0-9_-]+)/);
    const vimeoMatch = src.match(/player\.vimeo\.com\/video\/(\d+)/);
    const wrap = iframe.parentElement;

    if (ytMatch && ytMatch[1]) {
      const id = ytMatch[1];
      const replacement = `<p><img src="https://img.youtube.com/vi/${id}/hqdefault.jpg" alt="YouTube thumbnail"/><br/>&#9654; <a href="https://www.youtube.com/watch?v=${id}">Watch on YouTube</a></p>`;
      ;(wrap ?? iframe).insertAdjacentHTML('afterend', replacement);
      (wrap ?? iframe).remove();
    } else if (vimeoMatch && vimeoMatch[1]) {
      const id = vimeoMatch[1];
      ;(wrap ?? iframe).insertAdjacentHTML('afterend', `<p>&#9654; <a href="https://vimeo.com/${id}">Watch on Vimeo</a></p>`);
      (wrap ?? iframe).remove();
    } else {
      iframe.remove();
    }
  }
}

function rewriteTweetEmbeds(body: LDElement) {
  for (const el of body.querySelectorAll('.tweet')) {
    const link = el.querySelector('a')?.getAttribute('href');
    const text = el.textContent?.trim() ?? '';
    const bq = `<blockquote>${text}${link ? `<br/><a href="${link}">View on X</a>` : ''}</blockquote>`;
    el.outerHTML = bq;
  }
}

function collectImages(body: LDElement): NormalizedArticle['images'] {
  const images: NormalizedArticle['images'] = [];
  const seen = new Set<string>();
  let idx = 0;

  for (const img of body.querySelectorAll('img')) {
    const src = img.getAttribute('src') ?? '';
    if (!src || seen.has(src)) continue;
    seen.add(src);

    const upgraded = src.includes('substackcdn.com') ? src.replace(/w_\d+/, 'w_1456') : src;
    img.removeAttribute('srcset');
    img.setAttribute('src', upgraded);

    const ext = upgraded.split('?')[0]?.split('.').pop()?.toLowerCase() ?? 'jpg';
    const safeExt = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext) ? ext : 'jpg';
    images.push({ filename: `img-${idx++}.${safeExt}`, url: upgraded });
  }

  return images;
}
