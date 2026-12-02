// Asset_Manifest and Asset_Loader for Papel_Picado_Studio (app layer, not core). Req 2.7, 20.1-20.6.

export type AssetKind = 'image' | 'sound';
export type AssetValue = HTMLImageElement | AudioBuffer;

export interface AssetEntry {
  /** File name looked for in the Asset_Folder (`my_apps/papel-picado/assets/`). */
  name: string;
  kind: AssetKind;
  /** Built-in default (data URI) applied when the file is missing or fails to load. */
  fallback: string;
}

export interface LoadedAssets {
  get(name: string): AssetValue;
}

export const IMAGE_EXTENSIONS = ['svg', 'png', 'jpg', 'jpeg', 'webp'] as const;
export const SOUND_EXTENSIONS = ['mp3', 'ogg', 'wav'] as const;

const svgUri = (body: string, w = 64, h = 64): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`,
  )}`;

/** Solid-color rectangle: the "solid-color canvas" fallback in data-URI form. */
const solid = (color: string, w = 64, h = 64): string =>
  svgUri(`<rect width="${w}" height="${h}" fill="${color}"/>`, w, h);

/** Simple neutral icon fallback: a rounded square with a glyph-free body. */
const iconFallback = (color: string): string =>
  svgUri(`<rect x="6" y="6" width="52" height="52" rx="8" fill="none" stroke="${color}" stroke-width="4"/>`);

export const MANIFEST: AssetEntry[] = [
  { name: 'tissue-swatches.svg', kind: 'image', fallback: solid('#f06292', 256, 64) },
  { name: 'banner-string.svg', kind: 'image', fallback: solid('#8d6e63', 512, 16) },
  { name: 'scene-bg.svg', kind: 'image', fallback: solid('#fff3e0', 512, 512) },
  { name: 'icon-gouge.svg', kind: 'image', fallback: iconFallback('#333333') },
  { name: 'icon-blade.svg', kind: 'image', fallback: iconFallback('#333333') },
  { name: 'icon-fold.svg', kind: 'image', fallback: iconFallback('#333333') },
  { name: 'icon-unfold.svg', kind: 'image', fallback: iconFallback('#333333') },
  { name: 'icon-export.svg', kind: 'image', fallback: iconFallback('#333333') },
  { name: 'icon-undo.svg', kind: 'image', fallback: iconFallback('#333333') },
  { name: 'icon-redo.svg', kind: 'image', fallback: iconFallback('#333333') },
];

export type AssetLoaderFn = (entry: AssetEntry) => Promise<AssetValue>;

function extensionOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i + 1).toLowerCase();
}

/** True when the file extension is an accepted format for the entry's kind (Req 20.3). */
export function isAcceptedFormat(entry: AssetEntry): boolean {
  const ext = extensionOf(entry.name);
  const list: readonly string[] = entry.kind === 'image' ? IMAGE_EXTENSIONS : SOUND_EXTENSIONS;
  return list.includes(ext);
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

/** Default loader: fetches the file by name from the Asset_Folder (copied to the static output root). */
export const defaultLoader: AssetLoaderFn = async (entry) => {
  if (!isAcceptedFormat(entry)) throw new Error(`unsupported format for ${entry.name}`);
  const url = assetUrl(entry.name);
  if (entry.kind === 'image') return loadImage(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(await res.arrayBuffer());
  } finally {
    void ctx.close();
  }
};

/** Builds the built-in fallback value without any network or decode step, so it cannot fail. */
function buildFallback(entry: AssetEntry): AssetValue {
  if (entry.kind === 'image') {
    const img = new Image();
    img.src = entry.fallback;
    return img;
  }
  // Sounds: a one-sample silent buffer when the platform supports it.
  return new AudioBuffer({ length: 1, sampleRate: 44100 });
}

/**
 * Loads every manifest entry. A missing or failing file gets its built-in fallback and a
 * console.warn naming the file. Never rejects (Req 20.2, 20.4).
 */
export async function loadAssets(
  manifest: AssetEntry[],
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
        try {
          loaded.set(entry.name, buildFallback(entry));
        } catch {
          // Environment cannot construct the fallback (e.g. no AudioBuffer); skip, never reject.
        }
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
