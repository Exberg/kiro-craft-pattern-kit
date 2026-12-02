import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/index.js';

const DOC = fileURLToPath(new URL('../../../.kiro/steering/craft-rules.md', import.meta.url));

interface Row {
  name: string;
  maxSheetMm: { w: number; h: number };
  defaultBladeWidthMm: number;
  defaultEtchWidthMm: number;
}

/** Parse the preset table: data rows are `| name | W x H | n | n |`. */
function parseTable(md: string): Row[] {
  const rows: Row[] = [];
  for (const line of md.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (cells.length !== 4) continue;
    const sheet = /^(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)$/i.exec(cells[1]!);
    if (!sheet) continue; // header and separator rows
    rows.push({
      name: cells[0]!,
      maxSheetMm: { w: Number(sheet[1]), h: Number(sheet[2]) },
      defaultBladeWidthMm: Number(cells[2]),
      defaultEtchWidthMm: Number(cells[3]),
    });
  }
  return rows;
}

describe('steering craft-rules.md matches PRESETS (Req 22)', () => {
  const rows = parseTable(readFileSync(DOC, 'utf8'));

  it('has exactly one row per preset', () => {
    expect(rows.map((r) => r.name).sort()).toEqual(Object.keys(PRESETS).sort());
  });

  it('every value equals PRESETS', () => {
    for (const row of rows) {
      expect(PRESETS[row.name as keyof typeof PRESETS], row.name).toEqual(row);
    }
  });
});
