import { describe, expect, it } from 'vitest';
import type { LoadedAssets } from '../src/assets';
import { buildCursors } from '../src/cursors';

describe('buildCursors', () => {
  it('falls back to stock cursors when the tool images cannot be rasterized', () => {
    const assets: LoadedAssets = { get: () => new Image() };
    expect(buildCursors(assets)).toEqual({
      gouge: 'crosshair',
      blade: 'crosshair',
      scrape: 'crosshair',
      light: 'crosshair',
      none: 'grab',
    });
  });
});
