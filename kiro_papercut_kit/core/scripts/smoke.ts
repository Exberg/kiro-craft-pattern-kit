// Smoke_Test: cut a ring that leaves a floating center, bridge it, validate with `paper`.
// Prints `pieces: <n>` and exits 1 unless the piece count is 1 and the report passes.
import {
  addBridges,
  applyGouge,
  getPreset,
  validate,
  type BridgeRecord,
  type Design,
  type Polygon,
  type Pt,
  type SheetBox,
} from '../dist/index.js';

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

const presetResult = getPreset('paper');
if (!presetResult.ok) fail(presetResult.error);
const preset = presetResult.value;

const sheet: SheetBox = { w: 100, h: 100 };
const solid: Design = [
  {
    outer: [
      { x: 0, y: 0 },
      { x: sheet.w, y: 0 },
      { x: sheet.w, y: sheet.h },
      { x: 0, y: sheet.h },
    ],
    holes: [],
  },
];

// A 2 mm wide ring cut leaves the disc inside it floating.
const ring: Polygon = { outer: circle(50, 50, 30), holes: [circle(50, 50, 28)] };
const cut = applyGouge(solid, ring, sheet);

const bridged = addBridges(cut, sheet, preset);
if (!bridged.ok) fail(bridged.error);

const records: BridgeRecord[] = bridged.value.ops.map((o) => ({
  a: o.a,
  b: o.b,
  widthMm: o.widthMm,
}));
const report = validate(bridged.value.design, sheet, preset, records);

console.log(`pieces: ${report.pieceCount}`);
if (report.pieceCount !== 1 || !report.passing) {
  fail(`piece count ${report.pieceCount}, ${report.findings.length} finding(s)`);
}
