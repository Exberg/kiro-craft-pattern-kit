import { afterEach, describe, expect, it, vi } from 'vitest';
import { MANIFEST, loadAssets, type AssetEntry, type AssetLoader, type LoadedAsset } from '../src/assets';

describe('stencil-forge asset fallback', () => {
  afterEach(() => vi.restoreAllMocks());

  it('resolves, falls back and warns with the file name when one file fails; present file is returned as loaded', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const missing = 'icon-gouge.svg';
    const present = 'scene-bg.svg';
    const loadedImg = new Image();
    const loader: AssetLoader = async (entry: AssetEntry): Promise<LoadedAsset> => {
      if (entry.name === missing) throw new Error('404');
      return entry.name === present ? loadedImg : new Image();
    };

    const assets = await loadAssets(MANIFEST, loader);

    expect(assets.get(present)).toBe(loadedImg);

    const fb = assets.get(missing) as HTMLImageElement;
    const fallback = MANIFEST.find((e) => e.name === missing)!.fallback;
    expect(fb).toBeInstanceOf(HTMLImageElement);
    expect(fb.src).toBe(fallback);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![0])).toContain(missing);
  });
});
