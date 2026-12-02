import { applyOperation, initialState, toPatternPdf, type Operation, type Pt, type SheetBox } from '../dist/index.js';

function fail(message: string): never {
  console.error(`smoke test failed: ${message}`);
  process.exit(1);
}

function circle(cx: number, cy: number, r: number, n = 64): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    return { x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) };
  });
}

const sheet: SheetBox = { w: 100, h: 100 };
const loop = [...circle(50, 50, 30), circle(50, 50, 30)[0]!];

// A closed cut drops the disc it surrounds.
const cut: Operation = { type: 'blade', path: loop, halfWidths: loop.map(() => 0.5) };
const afterCut = applyOperation(initialState(sheet), cut, sheet);
console.log(`cut: ${afterCut.dropped.length} piece(s) fell out`);
if (afterCut.dropped.length !== 1) fail('expected the disc to fall out');

// The same loop scraped instead keeps everything.
const etch: Operation = { type: 'etch', path: loop, halfWidths: loop.map(() => 2) };
const afterEtch = applyOperation(initialState(sheet), etch, sheet);
console.log(`etch: ${afterEtch.dropped.length} piece(s) fell out`);
if (afterEtch.dropped.length !== 0 || afterEtch.etched.length === 0) fail('expected a scraped ring and no fallout');

const { tilePages } = await toPatternPdf({ ...afterEtch, sheet }, { paper: 'letter' });
console.log(`pattern: ${tilePages} page(s)`);
