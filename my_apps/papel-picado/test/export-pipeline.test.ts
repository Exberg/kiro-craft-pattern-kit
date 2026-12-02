import { describe, expect, it } from 'vitest';
import { PRESETS, createLog, parse } from '@paper-cut-kit/core';
import type { Design, Ring } from '@paper-cut-kit/core';
import { oplogFileName, oplogJson, runExport, summarizeReport } from '../src/export-pipeline';
const sq = (x: number, y: number, s: number): Ring => [
  { x, y },
  { x: x + s, y },
  { x: x + s, y: y + s },
  { x, y: y + s },
];
const preset = PRESETS.paper;
const sheet = { ...preset.maxSheetMm };
describe('papel-picado export pipeline', () => {
  it('bridges a floating island and reports one piece', () => {
    const design: Design = [
      { outer: sq(0, 0, sheet.w), holes: [sq(60, 60, 100)] },
      { outer: sq(80, 80, 40), holes: [] },
    ];
    const r = runExport(design, sheet, preset);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.bridgeCount).toBeGreaterThan(0);
    expect(r.report.pieceCount).toBe(1);
    expect(r.svg).toContain('<svg');
    expect(summarizeReport(r.report, r.bridgeCount)[0]).toBe('Pieces: 1');
  });
  it('round-trips the oplog and names the file', () => {
    const log = createLog(sheet, preset.name);
    expect(oplogFileName(log)).toMatch(/\.oplog\.json$/);
    expect(parse(oplogJson(log)).ok).toBe(true);
  });
});
