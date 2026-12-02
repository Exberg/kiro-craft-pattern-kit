import { describe, expect, it } from 'vitest';
import { PRESETS, getPreset } from '../src/index.js';

describe('Material_Presets', () => {
  it('defines paper, cardstock, pumpkin with design values', () => {
    expect(PRESETS.paper).toEqual({
      name: 'paper', minFeatureWidthMm: 0.8, minBridgeWidthMm: 1.0,
      maxSheetMm: { w: 297, h: 420 }, defaultBladeWidthMm: 0.5,
    });
    expect(PRESETS.cardstock).toEqual({
      name: 'cardstock', minFeatureWidthMm: 1.5, minBridgeWidthMm: 2.0,
      maxSheetMm: { w: 305, h: 305 }, defaultBladeWidthMm: 0.8,
    });
    expect(PRESETS.pumpkin).toEqual({
      name: 'pumpkin', minFeatureWidthMm: 6, minBridgeWidthMm: 8,
      maxSheetMm: { w: 300, h: 250 }, defaultBladeWidthMm: 3,
    });
  });

  it('getPreset returns each built-in', () => {
    for (const n of ['paper', 'cardstock', 'pumpkin']) {
      const r = getPreset(n);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value.name).toBe(n);
    }
  });

  it('getPreset errors on unknown names, naming the input', () => {
    for (const n of ['velvet', '', 'toString']) {
      const r = getPreset(n);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toContain(`"${n}"`);
    }
  });
});
