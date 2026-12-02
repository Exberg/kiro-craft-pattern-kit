import type { Result } from './types.js';

/**
 * Material limits used by the Bridge_Builder and Validator.
 */
export interface MaterialPreset {
  name: string;
  minFeatureWidthMm: number;
  minBridgeWidthMm: number;
  maxSheetMm: { w: number; h: number };
  defaultBladeWidthMm: number;
}

export type PresetName = 'paper' | 'cardstock' | 'pumpkin';

/** Built-in presets (Req 11.1). Values must match .kiro/steering/craft-rules.md (Req 22.1). */
export const PRESETS: Record<PresetName, MaterialPreset> = {
  paper: {
    name: 'paper',
    minFeatureWidthMm: 0.8,
    minBridgeWidthMm: 1.0,
    maxSheetMm: { w: 297, h: 420 },
    defaultBladeWidthMm: 0.5,
  },
  cardstock: {
    name: 'cardstock',
    minFeatureWidthMm: 1.5,
    minBridgeWidthMm: 2.0,
    maxSheetMm: { w: 305, h: 305 },
    defaultBladeWidthMm: 0.8,
  },
  pumpkin: {
    name: 'pumpkin',
    minFeatureWidthMm: 6,
    minBridgeWidthMm: 8,
    maxSheetMm: { w: 300, h: 250 },
    defaultBladeWidthMm: 3,
  },
};

/** Look up a built-in preset by name; unknown names yield an error naming the input (Req 21.5). */
export function getPreset(name: string): Result<MaterialPreset> {
  if (Object.prototype.hasOwnProperty.call(PRESETS, name)) {
    return { ok: true, value: PRESETS[name as PresetName] };
  }
  return {
    ok: false,
    error: `unknown preset "${name}"; expected one of: ${Object.keys(PRESETS).join(', ')}`,
    offset: 0,
  };
}
