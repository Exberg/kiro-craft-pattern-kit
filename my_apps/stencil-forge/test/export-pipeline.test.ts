import { describe, expect, it } from 'vitest';
import { PRESETS, createLog, parse } from '@paper-cut-kit/core';
import type { Design, Ring } from '@paper-cut-kit/core';
import { fullSheetDesign, PUMPKIN_SHEET } from '../src/mask';
import { oplogFileName, oplogJson, runExport, summarizeReport } from '../src/export-pipeline';
const sq = (x: number, y: number, s: number): Ring => [
  { x, y },
  { x: x + s, y },
  { x: x + s, y: y + s },
  { x, y: y + s },
];
describe('export pipeline', () => {
  it('bridges a floating island and reports one piece', async () => {
    const sheet = PUMPKIN_SHEET;
    const full = fullSheetDesign(sheet)[0]!;
    // Ring-shaped cut leaves a floating 40 mm island inside the hole.
    const design: Design = [
      { outer: full.outer, holes: [sq(60, 60, 100)] },
      { outer: sq(80, 80, 40), holes: [] },
    ];
    const r = await runExport(design, sheet, PRESETS.pumpkin);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.bridgeCount).toBeGreaterThan(0);
    expect(r.report.pieceCount).toBe(1);
    expect(r.svg).toContain('<svg');
    expect(r.summary[0]).toBe('Pieces: 1');
  });
  it('summarizes findings', () => {
    const lines = summarizeReport({
      pieceCount: 2,
      passing: false,
      findings: [{ kind: 'island', location: { x: 1, y: 2 } }],
    });
    expect(lines).toContain('Pieces: 2');
    expect(lines.some((l) => l.startsWith('- Floating island'))).toBe(true);
  });
  it('names and serializes the oplog for the Design_Folder', () => {
    const log = createLog(PUMPKIN_SHEET, 'pumpkin');
    expect(oplogFileName(log)).toMatch(/\.oplog\.json$/);
    expect(parse(oplogJson(log)).ok).toBe(true);
  });
});
