import { describe, expect, it } from 'vitest';
import { PRESETS, createLog, parse } from '@paper-cut-kit/core';
import type { Design, Ring } from '@paper-cut-kit/core';
import { cuttingSvg, oplogFileName, oplogJson } from '../src/export-pipeline';

const sq = (x: number, y: number, s: number): Ring => [
  { x, y },
  { x: x + s, y },
  { x: x + s, y: y + s },
  { x, y: y + s },
];

const preset = PRESETS.paper;
const sheet = { ...preset.maxSheetMm };

describe('papel-picado export pipeline', () => {
  it('writes one cut path per hole', () => {
    const outer: Ring = [{ x: 0, y: 0 }, { x: sheet.w, y: 0 }, { x: sheet.w, y: sheet.h }, { x: 0, y: sheet.h }];
    const design: Design = [{ outer, holes: [sq(60, 60, 100), sq(20, 250, 30)] }];
    const svg = cuttingSvg(design, sheet);
    expect(svg).toContain('width="297mm"');
    expect(svg.match(/<path /g)).toHaveLength(2);
  });

  it('round-trips the oplog and names the file', () => {
    const log = createLog(sheet, preset.name);
    expect(oplogFileName(log)).toMatch(/\.oplog\.json$/);
    expect(parse(oplogJson(log)).ok).toBe(true);
  });
});
