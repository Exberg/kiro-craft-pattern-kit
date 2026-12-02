import type { Result } from './types.js';

export interface MaterialPreset {
  name: string;
  maxSheetMm: { w: number; h: number };
  /** Width of a cut-through blade stroke. */
  defaultBladeWidthMm: number;
  /** Width of a scraper (etch) stroke. */
  defaultEtchWidthMm: number;
}

export type PresetName = 'paper' | 'cardstock' | 'pumpkin';

/** Built-in presets. Values must match .kiro/steering/craft-rules.md. */
export const PRESETS: Record<PresetName, MaterialPreset> = {
  paper: {
    name: 'paper',
    maxSheetMm: { w: 297, h: 420 },
    defaultBladeWidthMm: 0.5,
    defaultEtchWidthMm: 2,
  },
  cardstock: {
    name: 'cardstock',
    maxSheetMm: { w: 305, h: 305 },
    defaultBladeWidthMm: 0.8,
    defaultEtchWidthMm: 3,
  },
  pumpkin: {
    name: 'pumpkin',
    maxSheetMm: { w: 300, h: 250 },
    defaultBladeWidthMm: 3,
    defaultEtchWidthMm: 8,
  },
};

/** Look up a built-in preset by name; unknown names yield an error naming the input. */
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
