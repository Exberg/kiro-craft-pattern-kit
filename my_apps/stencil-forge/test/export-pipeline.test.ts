import { describe, expect, it } from 'vitest';
import { createLog, parse } from '@paper-cut-kit/core';
import type { Design, Ring } from '@paper-cut-kit/core';
import { fullSheetDesign, PUMPKIN_SHEET } from '../src/mask';
import { buildPattern, oplogFileName, oplogJson } from '../src/export-pipeline';

const sq = (x: number, y: number, s: number): Ring => [
  { x, y },
  { x: x + s, y },
  { x: x + s, y: y + s },
  { x, y: y + s },
];

describe('export pipeline', () => {
  it('builds a multi-page PDF pattern and an SVG with cut and scrape areas', async () => {
    const full = fullSheetDesign(PUMPKIN_SHEET)[0]!;
    const design: Design = [{ outer: full.outer, holes: [sq(60, 60, 40)] }];
    const etched: Design = [{ outer: sq(150, 60, 40), holes: [] }];
    const r = await buildPattern(design, etched, PUMPKIN_SHEET, 'letter');
    expect(r.pages).toBeGreaterThan(1);
    expect(new TextDecoder().decode(r.pdf.slice(0, 5))).toBe('%PDF-');
    expect(r.svg).toContain('fill="#000000"');
    expect(r.svg).toContain('fill="#c4c4c4"');
  });

  it('names and serializes the oplog for the Design_Folder', () => {
    const log = createLog(PUMPKIN_SHEET, 'pumpkin');
    expect(oplogFileName(log)).toMatch(/\.oplog\.json$/);
    expect(parse(oplogJson(log)).ok).toBe(true);
  });
});
