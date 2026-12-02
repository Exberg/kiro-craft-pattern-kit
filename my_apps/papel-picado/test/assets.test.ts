import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadAssets, MANIFEST, type AssetEntry, type AssetLoaderFn } from '../src/assets';

// Validates: Requirements 20.4, 24.7

describe('papel-picado asset fallback', () => {
  afterEach(() => vi.restoreAllMocks());

  it('resolves with the fallback and warns with the file name when one file fails to load', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const missing = MANIFEST[0] as AssetEntry;
    const present = MANIFEST[1] as AssetEntry;
    const loadedImg = new Image();

    const loader: AssetLoaderFn = async (entry) => {
      if (entry.name === missing.name) throw new Error('not found');
      return loadedImg;
    };

    const assets = await loadAssets([missing, present], loader);

    const fallback = assets.get(missing.name) as HTMLImageElement;
    expect(fallback).toBeInstanceOf(HTMLImageElement);
    expect(fallback).not.toBe(loadedImg);
    expect(fallback.getAttribute('src')).toBe(missing.fallback);

    expect(assets.get(present.name)).toBe(loadedImg);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain(missing.name);
  });

  it('does not warn when every file loads', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const img = new Image();
    const assets = await loadAssets(MANIFEST, async () => img);
    expect(assets.get(MANIFEST[0]!.name)).toBe(img);
    expect(warn).not.toHaveBeenCalled();
  });
});
