// Asset_Manifest and Asset_Loader (Req 20). App layer only; the Core_Library has no asset code (Req 2.7).

export interface AssetEntry {
  /** File name looked for in the Asset_Folder (my_apps/stencil-forge/assets/). */
  name: string;
  kind: 'image' | 'sound';
  /** Built-in default: a data URI used when the file is missing or fails to load. */
  fallback: string;
}

export type LoadedAsset = HTMLImageElement | AudioBuffer;

export interface LoadedAssets {
  get(name: string): LoadedAsset;
}

export type AssetLoader = (entry: AssetEntry) => Promise<LoadedAsset>;

export const IMAGE_EXTENSIONS = ['svg', 'png', 'jpg', 'jpeg', 'webp'] as const;
export const SOUND_EXTENSIONS = ['mp3', 'ogg', 'wav'] as const;

const svgUri = (body: string, w = 64, h = 64): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`,
  )}`;

const solid = (color: string): string => svgUri(`<rect width="64" height="64" fill="${color}"/>`);

const icon = (glyph: string): string =>
  svgUri(
    `<rect width="64" height="64" rx="10" fill="#2b1a0e"/>` +
      `<path d="${glyph}" fill="none" stroke="#ff8c1a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  );

export const MANIFEST: AssetEntry[] = [
  { name: 'scene-bg.svg', kind: 'image', fallback: solid('#120a1c') },
  { name: 'icon-gouge.svg', kind: 'image', fallback: icon('M16 48 L32 16 L48 48 Z') },
  { name: 'icon-blade.svg', kind: 'image', fallback: icon('M14 50 L50 14') },
  { name: 'icon-rotate.svg', kind: 'image', fallback: icon('M48 32 A16 16 0 1 1 32 16 M32 8 L32 24 L44 16') },
  { name: 'icon-export.svg', kind: 'image', fallback: icon('M32 12 V42 M20 30 L32 42 L44 30 M16 52 H48') },
  { name: 'icon-undo.svg', kind: 'image', fallback: icon('M24 20 L14 30 L24 40 M14 30 H40 A10 10 0 0 1 40 50 H30') },
  { name: 'icon-redo.svg', kind: 'image', fallback: icon('M40 20 L50 30 L40 40 M50 30 H24 A10 10 0 0 0 24 50 H34') },
  { name: 'pumpkin-skin.png', kind: 'image', fallback: solid('#e8741a') },
  { name: 'candle-glow.png', kind: 'image', fallback: solid('#ffb347') },
];

function extensionOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i + 1).toLowerCase();
}

function assetUrl(name: string): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  return `${base}${encodeURIComponent(name)}`;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`image failed to load: ${url}`));
    img.src = url;
  });
}

/** Default loader: fetches the named file from the Asset_Folder (copied to dist/ by Vite). */
export const defaultLoader: AssetLoader = async (entry) => {
  const ext = extensionOf(entry.name);
  const accepted: readonly string[] = entry.kind === 'image' ? IMAGE_EXTENSIONS : SOUND_EXTENSIONS;
  if (!accepted.includes(ext)) throw new Error(`unsupported ${entry.kind} format ".${ext}"`);
  const url = assetUrl(entry.name);
  if (entry.kind === 'image') return loadImage(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.arrayBuffer();
  const Ctx =
    globalThis.AudioContext ??
    (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error('AudioContext unavailable');
  return new Ctx().decodeAudioData(data);
};

function makeFallback(entry: AssetEntry): LoadedAsset {
  if (entry.kind === 'sound') {
    // Silent one-sample buffer when AudioBuffer is available; sounds have no visual default.
    if (typeof AudioBuffer !== 'undefined') return new AudioBuffer({ length: 1, sampleRate: 44100 });
    return {} as AudioBuffer;
  }
  const img = new Image();
  img.src = entry.fallback;
  return img;
}

/** Loads every manifest entry by name. A failed load logs console.warn naming the file and uses the fallback. Never rejects. */
export async function loadAssets(
  manifest: AssetEntry[],
  loader: AssetLoader = defaultLoader,
): Promise<LoadedAssets> {
  const loaded = new Map<string, LoadedAsset>();
  await Promise.all(
    manifest.map(async (entry) => {
      try {
        loaded.set(entry.name, await loader(entry));
      } catch (err) {
        console.warn(`Asset "${entry.name}" failed to load; using built-in fallback.`, err);
        try {
          loaded.set(entry.name, makeFallback(entry));
        } catch (fallbackErr) {
          console.warn(`Fallback for asset "${entry.name}" also failed.`, fallbackErr);
        }
      }
    }),
  );
  return {
    get(name: string): LoadedAsset {
      const asset = loaded.get(name);
      if (asset) return asset;
      const entry = manifest.find((e) => e.name === name);
      return makeFallback(entry ?? { name, kind: 'image', fallback: solid('#000') });
    },
  };
}
