import sharp from 'sharp';
import satori, { type SatoriOptions } from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import type { ReactNode } from 'react';
import type { ComposeCoverRequest } from '@aqp/shared';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FONTS_DIR = join(__dirname, '../fonts');

// Fonts are loaded once at startup
let _fonts: Array<{ name: string; data: ArrayBuffer; weight: number; style: string }> | null = null;

function getFonts() {
  if (_fonts) return _fonts;
  _fonts = [
    {
      name: 'EB Garamond',
      data: readFileSync(join(FONTS_DIR, 'EBGaramond-Regular.ttf')).buffer,
      weight: 400,
      style: 'normal',
    },
    {
      name: 'EB Garamond',
      data: readFileSync(join(FONTS_DIR, 'EBGaramond-Bold.ttf')).buffer,
      weight: 700,
      style: 'normal',
    },
    {
      name: 'Inter',
      data: readFileSync(join(FONTS_DIR, 'Inter-Regular.ttf')).buffer,
      weight: 400,
      style: 'normal',
    },
    {
      name: 'Inter',
      data: readFileSync(join(FONTS_DIR, 'Inter-Medium.ttf')).buffer,
      weight: 500,
      style: 'normal',
    },
    {
      name: 'Inter',
      data: readFileSync(join(FONTS_DIR, 'Inter-Bold.ttf')).buffer,
      weight: 700,
      style: 'normal',
    },
  ];
  return _fonts;
}

const W = 1600;
const H = 2560;
const TIMEOUT_MS = 8_000;

export async function composeCover(req: ComposeCoverRequest): Promise<Buffer> {
  if (req.coverImageUrl) {
    try {
      return await heroImageCover(req);
    } catch (err) {
      console.warn('Hero image fetch failed, falling back to typography cover:', err);
    }
  }
  return typographyCover(req);
}

async function heroImageCover(req: ComposeCoverRequest): Promise<Buffer> {
  const imageUrl = req.coverImageUrl!;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const imgRes = await fetch(imageUrl, { signal: controller.signal });
  clearTimeout(timer);

  if (!imgRes.ok) throw new Error(`Image fetch ${imgRes.status}`);
  const imgBuf = Buffer.from(await imgRes.arrayBuffer());

  // Resize with attention focal-point crop to portrait 1600×2560
  const resized = await sharp(imgBuf)
    .resize(W, H, { fit: 'cover', position: sharp.strategy.attention })
    .toBuffer();

  // Build text overlay (transparent background)
  const overlay = await buildOverlay(req, 'hero');

  // Composite
  const final = await sharp(resized)
    .composite([{ input: overlay, blend: 'over' }])
    .png()
    .toBuffer();

  return final;
}

async function typographyCover(req: ComposeCoverRequest): Promise<Buffer> {
  const gradient = pickGradient(req.publicationName);

  // Generate a gradient background SVG → PNG
  const bgSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${gradient[0]}"/>
        <stop offset="100%" stop-color="${gradient[1]}"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/>
  </svg>`;

  const bg = await sharp(Buffer.from(bgSvg)).png().toBuffer();

  const overlay = await buildOverlay(req, 'typography');

  const final = await sharp(bg)
    .composite([{ input: overlay, blend: 'over' }])
    .png()
    .toBuffer();

  return final;
}

async function buildOverlay(
  req: ComposeCoverRequest,
  mode: 'hero' | 'typography',
): Promise<Buffer> {
  const isHero = mode === 'hero';
  const titleFontSize = clampTitleSize(req.title);
  const formattedDate = formatDate(req.publishedAt);

  const jsx = (
    isHero
      ? buildHeroOverlayJsx(req, titleFontSize, formattedDate)
      : buildTypographyJsx(req, titleFontSize, formattedDate)
  ) as unknown as ReactNode;

  const opts: SatoriOptions = {
    width: W,
    height: H,
    fonts: getFonts() as SatoriOptions['fonts'],
  };
  const svg = await satori(jsx, opts);

  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: W } });
  return Buffer.from(resvg.render().asPng());
}

function buildHeroOverlayJsx(req: ComposeCoverRequest, titleFontSize: number, date: string) {
  return {
    type: 'div',
    props: {
      style: {
        width: W,
        height: H,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        background: 'linear-gradient(to bottom, transparent 0%, transparent 50%, rgba(0,0,0,0.55) 75%, rgba(0,0,0,0.92) 100%)',
        padding: '0 80px 100px',
        position: 'relative',
      },
      children: [
        {
          type: 'div',
          props: {
            style: { color: 'rgba(255,255,255,0.85)', fontFamily: 'Inter', fontWeight: 700, fontSize: 38, letterSpacing: '0.18em', textTransform: 'uppercase', marginBottom: 32 },
            children: req.publicationName,
          },
        },
        {
          type: 'div',
          props: {
            style: { color: '#ffffff', fontFamily: 'EB Garamond', fontWeight: 700, fontSize: titleFontSize, lineHeight: 1.05, marginBottom: 40 },
            children: req.title,
          },
        },
        {
          type: 'div',
          props: {
            style: { color: 'rgba(255,255,255,0.72)', fontFamily: 'Inter', fontWeight: 500, fontSize: 34 },
            children: `by ${req.author} · ${date}`,
          },
        },
        {
          type: 'div',
          props: {
            style: { position: 'absolute', bottom: 60, right: 80, color: 'rgba(255,255,255,0.45)', fontFamily: 'Inter', fontWeight: 600, fontSize: 22, letterSpacing: '0.12em' },
            children: 'A QUIET PLACE',
          },
        },
      ],
    },
  };
}

function buildTypographyJsx(req: ComposeCoverRequest, titleFontSize: number, date: string) {
  return {
    type: 'div',
    props: {
      style: {
        width: W,
        height: H,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '120px 100px',
        position: 'relative',
        gap: 40,
      },
      children: [
        {
          type: 'div',
          props: {
            style: { color: 'rgba(255,255,255,0.85)', fontFamily: 'Inter', fontWeight: 700, fontSize: 38, letterSpacing: '0.18em', textTransform: 'uppercase' },
            children: req.publicationName,
          },
        },
        {
          type: 'div',
          props: {
            style: { color: '#ffffff', fontFamily: 'EB Garamond', fontWeight: 700, fontSize: titleFontSize, lineHeight: 1.05, textAlign: 'center' },
            children: req.title,
          },
        },
        {
          type: 'div',
          props: {
            style: { width: 80, height: 2, background: 'rgba(255,255,255,0.4)' },
            children: '',
          },
        },
        {
          type: 'div',
          props: {
            style: { color: 'rgba(255,255,255,0.72)', fontFamily: 'Inter', fontWeight: 500, fontSize: 34 },
            children: `by ${req.author} · ${date}`,
          },
        },
        {
          type: 'div',
          props: {
            style: { position: 'absolute', bottom: 60, right: 80, color: 'rgba(255,255,255,0.45)', fontFamily: 'Inter', fontWeight: 600, fontSize: 22, letterSpacing: '0.12em' },
            children: 'A QUIET PLACE',
          },
        },
      ],
    },
  };
}

function clampTitleSize(title: string): number {
  if (title.length < 30) return 128;
  if (title.length < 60) return 108;
  if (title.length < 90) return 96;
  return 80;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  } catch {
    return iso.split('T')[0] ?? iso;
  }
}

// 6 deterministic gradients keyed by hash(publicationName)
const GRADIENTS: [string, string][] = [
  ['#1a1a2e', '#16213e'],
  ['#0f2027', '#203a43'],
  ['#1b2838', '#2a3f54'],
  ['#2d1b69', '#11998e'],
  ['#360033', '#0b8793'],
  ['#1a1a1a', '#363636'],
];

function pickGradient(name: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return GRADIENTS[Math.abs(hash) % GRADIENTS.length]!;
}
