import type { Pt } from './types.js';

/** Glyph grid: 4 units wide, 6 units tall, y down. */
const GLYPH_W = 4;
const GLYPH_H = 6;
/** Distance between the starts of two glyphs, in grid units. */
const ADVANCE = 6;

const O = '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0';
const DOT = '2,5.4 2,6';

/** Single-line stroke font. Strokes are separated by `|`, points by spaces. */
const GLYPHS: Record<string, string> = {
  A: '0,6 2,0 4,6 | 1,4 3,4',
  B: '0,6 0,0 3,0 4,1 4,2 3,3 0,3 | 3,3 4,4 4,5 3,6 0,6',
  C: '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5',
  D: '0,0 0,6 3,6 4,5 4,1 3,0 0,0',
  E: '4,0 0,0 0,6 4,6 | 0,3 3,3',
  F: '4,0 0,0 0,6 | 0,3 3,3',
  G: '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3 2,3',
  H: '0,0 0,6 | 4,0 4,6 | 0,3 4,3',
  I: '1,0 3,0 | 2,0 2,6 | 1,6 3,6',
  J: '4,0 4,5 3,6 1,6 0,5',
  K: '0,0 0,6 | 4,0 0,4 | 1,3 4,6',
  L: '0,0 0,6 4,6',
  M: '0,6 0,0 2,3 4,0 4,6',
  N: '0,6 0,0 4,6 4,0',
  O,
  P: '0,6 0,0 3,0 4,1 4,2 3,3 0,3',
  Q: `${O} | 2,4 4,6`,
  R: '0,6 0,0 3,0 4,1 4,2 3,3 0,3 | 2,3 4,6',
  S: '4,1 3,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 1,6 0,5',
  T: '0,0 4,0 | 2,0 2,6',
  U: '0,0 0,5 1,6 3,6 4,5 4,0',
  V: '0,0 2,6 4,0',
  W: '0,0 1,6 2,3 3,6 4,0',
  X: '0,0 4,6 | 4,0 0,6',
  Y: '0,0 2,3 4,0 | 2,3 2,6',
  Z: '0,0 4,0 0,6 4,6',
  '0': `${O} | 0,5 4,1`,
  '1': '1,1 2,0 2,6 | 1,6 3,6',
  '2': '0,1 1,0 3,0 4,1 4,2 0,6 4,6',
  '3': '0,1 1,0 3,0 4,1 4,2 3,3 1,3 | 3,3 4,4 4,5 3,6 1,6 0,5',
  '4': '3,6 3,0 0,4 4,4',
  '5': '4,0 0,0 0,3 3,3 4,4 4,5 3,6 1,6 0,5',
  '6': '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,4 3,3 0,3',
  '7': '0,0 4,0 1,6',
  '8': '1,3 0,2 0,1 1,0 3,0 4,1 4,2 3,3 1,3 0,4 0,5 1,6 3,6 4,5 4,4 3,3',
  '9': '4,3 1,3 0,2 0,1 1,0 3,0 4,1 4,5 3,6 1,6 0,5',
  '-': '1,3 3,3',
  '!': `2,0 2,4 | ${DOT}`,
  '?': `0,1 1,0 3,0 4,1 4,2 2,3 2,4 | ${DOT}`,
  '.': DOT,
  "'": '2,0 2,1.5',
};

const parsed = new Map<string, Pt[][]>(
  Object.entries(GLYPHS).map(([ch, src]) => [
    ch,
    src.split('|').map((stroke) =>
      stroke
        .trim()
        .split(/\s+/)
        .map((pair) => {
          const [x, y] = pair.split(',').map(Number);
          return { x: x!, y: y! };
        }),
    ),
  ]),
);

/** Characters the stroke font can draw (besides space). Lowercase input is drawn in capitals. */
export const TEXT_CHARSET: string = [...parsed.keys()].join('');

export interface TextLayout {
  /** Centre of the text block, sheet mm. */
  center: Pt;
  /** Height of a capital letter, mm. */
  capHeightMm: number;
  /** When set, the text shrinks so its width stays within this many mm. */
  maxWidthMm?: number;
}

/**
 * Lay out one line of text as open polylines in sheet mm, ready to use as blade or etch paths.
 * Unknown characters are skipped but still take up space.
 */
export function layoutText(text: string, layout: TextLayout): Pt[][] {
  const chars = [...text.toUpperCase()];
  if (chars.length === 0) return [];
  const widthUnits = (chars.length - 1) * ADVANCE + GLYPH_W;
  let k = layout.capHeightMm / GLYPH_H;
  if (layout.maxWidthMm !== undefined && widthUnits * k > layout.maxWidthMm) {
    k = layout.maxWidthMm / widthUnits;
  }
  const x0 = layout.center.x - (widthUnits * k) / 2;
  const y0 = layout.center.y - (GLYPH_H * k) / 2;
  const out: Pt[][] = [];
  chars.forEach((ch, i) => {
    const strokes = parsed.get(ch);
    if (!strokes) return;
    const gx = x0 + i * ADVANCE * k;
    for (const s of strokes) out.push(s.map((p) => ({ x: gx + p.x * k, y: y0 + p.y * k })));
  });
  return out;
}
