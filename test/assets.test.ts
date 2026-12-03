import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MANIFEST, loadAssets, type AssetEntry } from '../src/assets';

const failing = async (): Promise<never> => {
  throw new Error('missing');
};

describe('assets', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the fallback for a missing image file', async () => {
    const entry: AssetEntry = { name: 'face-happy.webp', kind: 'image', fallback: 'data:image/svg+xml;utf8,x' };
    const assets = await loadAssets([entry], failing);
    const img = assets.get(entry.name) as HTMLImageElement;
    expect(img.src).toBe(entry.fallback);
  });

  it('returns silence for a missing sound file', async () => {
    const entry = MANIFEST.find((e) => e.kind === 'sound')!;
    const assets = await loadAssets([entry], failing);
    expect(assets.get(entry.name)).toBeInstanceOf(ArrayBuffer);
  });

  it('resolves when every file fails and still serves every manifest name', async () => {
    const assets = await loadAssets(MANIFEST, failing);
    for (const e of MANIFEST) expect(() => assets.get(e.name)).not.toThrow();
  });

  it('manifest names are unique and cover the listed files', () => {
    const names = MANIFEST.map((e) => e.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain('face-scare.webp');
    expect(names).toContain('skin-night-3.png');
    expect(names).toContain('music-loop.mp3');
    expect(names).not.toContain('candle-full-lit.webp');
  });
});
