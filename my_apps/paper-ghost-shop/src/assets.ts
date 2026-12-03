export type AssetKind = 'image' | 'sound';
/** Images load as decoded elements. Sounds load as raw bytes and are decoded after the first gesture. */
export type AssetValue = HTMLImageElement | ArrayBuffer;

export interface AssetEntry {
  /** File name looked for in the Asset_Folder (`my_apps/paper-ghost-shop/assets/`). */
  name: string;
  kind: AssetKind;
  /** Built-in default (data URI) used when the file is missing or fails to load. */
  fallback: string;
}

export interface LoadedAssets {
  get(name: string): AssetValue;
}

export const IMAGE_EXTENSIONS = ['svg', 'png', 'jpg', 'jpeg', 'webp'] as const;
export const SOUND_EXTENSIONS = ['mp3', 'ogg', 'wav'] as const;

const svgUri = (body: string, w: number, h: number): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`,
  )}`;

const solid = (color: string, w: number, h: number): string =>
  svgUri(`<rect width="${w}" height="${h}" fill="${color}"/>`, w, h);

const rounded = (fill: string, stroke: string, w: number, h: number, r: number): string =>
  svgUri(
    `<rect x="3" y="3" width="${w - 6}" height="${h - 6}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="6"/>`,
    w,
    h,
  );

/** Transparent image: the "no skin" fallback. */
const empty = (w: number, h: number): string => svgUri('', w, h);

const textLabel = (label: string): string =>
  svgUri(
    `<text x="64" y="72" font-family="monospace" font-size="24" text-anchor="middle" fill="#2b2238">${label}</text>`,
    128,
    128,
  );

/** One-sample silent WAV, built byte by byte. Decoding it plays nothing. */
function silentWavUri(): string {
  const bytes = new Uint8Array(46);
  const v = new DataView(bytes.buffer);
  const tag = (o: number, s: string): void => {
    for (let i = 0; i < 4; i++) bytes[o + i] = s.charCodeAt(i);
  };
  tag(0, 'RIFF');
  v.setUint32(4, 38, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, 44100, true);
  v.setUint32(28, 88200, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  tag(36, 'data');
  v.setUint32(40, 2, true);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return `data:audio/wav;base64,${btoa(bin)}`;
}

const NEUTRAL_FACE = svgUri(
  '<ellipse cx="16" cy="12" rx="6" ry="9" fill="#2b2238"/><ellipse cx="43" cy="12" rx="6" ry="9" fill="#2b2238"/>',
  59,
  23,
);
const GHOST_BODY = svgUri(
  '<path d="M20 230V110C20 50 70 10 117 10S214 50 214 110V230L180 210L150 230L117 210L84 230L54 210Z" fill="#ffffff" stroke="#2b2238" stroke-width="8" stroke-linejoin="round"/>',
  234,
  235,
);
const PURPLE_BLACK = '#1a1325';
const SILENCE = silentWavUri();

const IMAGE_FILES: Array<[string, string]> = [
  ['ghost-silhouette.webp', GHOST_BODY],
  ['face-neutral.webp', NEUTRAL_FACE],
  ['face-happy.webp', NEUTRAL_FACE],
  ['face-angry.webp', NEUTRAL_FACE],
  ['face-scare.webp', NEUTRAL_FACE],
  ['bg-shop.webp', solid(PURPLE_BLACK, 1344, 756)],
  ['bg-night.webp', solid(PURPLE_BLACK, 1344, 756)],
  ['candle-unlit.webp', solid('#f5ead0', 222, 389)],
  [
    'flame.webp',
    svgUri('<path d="M28 6C40 30 46 48 28 88C10 48 16 30 28 6Z" fill="#ff9a2e"/>', 56, 96),
  ],
  ['paper.webp', empty(256, 256)],
  ['ui-panel.webp', rounded('#f5ead0', '#d4a537', 96, 96, 12)],
  ['ui-button.webp', rounded('#f5ead0', '#2b2238', 96, 48, 10)],
  ['ui-ribbon.webp', solid('#5b3a8c', 96, 32)],
  ['ui-bubble.webp', rounded('#f5ead0', '#2b2238', 96, 54, 16)],
  ['skin-night-1.png', empty(64, 64)],
  ['skin-night-2.png', empty(64, 64)],
  ['skin-night-3.png', empty(64, 64)],
];

const ICONS = ['blade', 'gouge', 'undo', 'peek', 'serve', 'brush', 'eraser', 'lock'] as const;

const SOUND_FILES = [
  'sfx-scream.mp3',
  'sfx-snuff.mp3',
  'sfx-cut.mp3',
  'sfx-served.mp3',
  'sfx-angry.mp3',
  'sfx-click.mp3',
  'music-loop.mp3',
] as const;

/** Every asset the Game loads. `candle-full-lit.webp` is reference art and is not loaded. */
export const MANIFEST: AssetEntry[] = [
  ...IMAGE_FILES.map(([name, fallback]): AssetEntry => ({ name, kind: 'image', fallback })),
  ...ICONS.map(
    (icon): AssetEntry => ({ name: `icon-${icon}.webp`, kind: 'image', fallback: textLabel(icon) }),
  ),
  ...SOUND_FILES.map((name): AssetEntry => ({ name, kind: 'sound', fallback: SILENCE })),
];

export type AssetLoaderFn = (entry: AssetEntry) => Promise<AssetValue>;

function extensionOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i + 1).toLowerCase();
}

/** True when the file extension is an accepted format for the entry's kind. */
export function isAcceptedFormat(entry: AssetEntry): boolean {
  const list: readonly string[] = entry.kind === 'image' ? IMAGE_EXTENSIONS : SOUND_EXTENSIONS;
  return list.includes(extensionOf(entry.name));
}

function assetUrl(name: string): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  return `${base}${encodeURIComponent(name)}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed to decode image ${src}`));
    img.src = src;
  });
}

/** Default loader: fetches the file by name from the Asset_Folder (served from the static root). */
export const defaultLoader: AssetLoaderFn = async (entry) => {
  if (!isAcceptedFormat(entry)) throw new Error(`unsupported format for ${entry.name}`);
  const url = assetUrl(entry.name);
  if (entry.kind === 'image') return loadImage(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.arrayBuffer();
};

function dataUriBytes(uri: string): ArrayBuffer {
  const bin = atob(uri.slice(uri.indexOf(',') + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** Builds the built-in fallback without any network step. */
export function buildFallback(entry: AssetEntry): AssetValue {
  if (entry.kind === 'image') {
    const img = new Image();
    img.src = entry.fallback;
    return img;
  }
  try {
    return dataUriBytes(entry.fallback);
  } catch {
    return new ArrayBuffer(0);
  }
}

/**
 * Loads every manifest entry. A missing or failing file gets its built-in fallback and a
 * console.warn naming the file. Never rejects (Req 15.2).
 */
export async function loadAssets(
  manifest: AssetEntry[] = MANIFEST,
  loader: AssetLoaderFn = defaultLoader,
): Promise<LoadedAssets> {
  const loaded = new Map<string, AssetValue>();
  await Promise.all(
    manifest.map(async (entry) => {
      try {
        loaded.set(entry.name, await loader(entry));
      } catch (err) {
        console.warn(
          `[assets] "${entry.name}" is missing or failed to load (${err instanceof Error ? err.message : String(err)}); using built-in fallback.`,
        );
        loaded.set(entry.name, buildFallback(entry));
      }
    }),
  );
  return {
    get(name: string): AssetValue {
      const v = loaded.get(name);
      if (!v) throw new Error(`Unknown asset: ${name}`);
      return v;
    },
  };
}
