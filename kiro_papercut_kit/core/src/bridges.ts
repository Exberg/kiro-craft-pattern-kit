import { clipperEngine as engine } from './engine-clipper.js';
import { detectIslands } from './islands.js';
import type { Operation } from './ops.js';
import type { MaterialPreset } from './presets.js';
import type { Design, Polygon, Pt, Ring, SheetBox } from './types.js';

type BridgeOp = Extract<Operation, { type: 'bridge' }>;

/** Successful bridge insertion: the reconnected Design and the recorded `bridge` ops. */
export type BridgeOk = { ok: true; value: { design: Design; ops: BridgeOp[] } };
/**
 * Failure: same `ok/error/offset` shape as `Result` in types.ts (offset is always 0),
 * plus `islands`, a representative point of each island that could not be reconnected.
 */
export type BridgeErr = { ok: false; error: string; offset: number; islands: Pt[] };
export type BridgeResult = BridgeOk | BridgeErr;

/**
 * Shortest segment between two ring sets, found as the minimum vertex-to-edge
 * distance in both directions. Returns `a` on ringsA and `b` on ringsB, or null
 * when either side has no usable geometry.
 *
 * Hot path of the live preview (Req 14.2): works on squared distances over flat
 * edge arrays and skips edges whose bounding box is already farther than the best hit.
 */
export function shortestSegment(
  ringsA: Ring[],
  ringsB: Ring[],
): { a: Pt; b: Pt; length: number } | null {
  let bestD2 = Infinity;
  let best: { a: Pt; b: Pt } | null = null;
  const scan = (from: Ring[], to: Ring[], flip: boolean): void => {
    let n = 0;
    for (const s of to) n += s.length;
    const ax = new Float64Array(n);
    const ay = new Float64Array(n);
    const bx = new Float64Array(n);
    const by = new Float64Array(n);
    let k = 0;
    for (const s of to) {
      for (let i = 0; i < s.length; i++) {
        const p = s[i]!;
        const q = s[(i + 1) % s.length]!;
        ax[k] = p.x;
        ay[k] = p.y;
        bx[k] = q.x;
        by[k] = q.y;
        k++;
      }
    }
    for (const r of from) {
      for (const p of r) {
        const px = p.x;
        const py = p.y;
        for (let e = 0; e < n; e++) {
          const x0 = ax[e]!;
          const y0 = ay[e]!;
          const x1 = bx[e]!;
          const y1 = by[e]!;
          // Lower bound: squared distance from p to the edge's bounding box.
          const lx = Math.max(Math.min(x0, x1) - px, 0, px - Math.max(x0, x1));
          const ly = Math.max(Math.min(y0, y1) - py, 0, py - Math.max(y0, y1));
          if (lx * lx + ly * ly >= bestD2) continue;
          const dx = x1 - x0;
          const dy = y1 - y0;
          const l2 = dx * dx + dy * dy;
          let t = l2 === 0 ? 0 : ((px - x0) * dx + (py - y0) * dy) / l2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = x0 + t * dx;
          const qy = y0 + t * dy;
          const d2 = (px - qx) * (px - qx) + (py - qy) * (py - qy);
          if (d2 < bestD2) {
            bestD2 = d2;
            const q = { x: qx, y: qy };
            best = flip ? { a: q, b: p } : { a: p, b: q };
          }
        }
      }
    }
  };
  scan(ringsA, ringsB, false);
  scan(ringsB, ringsA, true);
  const found = best as { a: Pt; b: Pt } | null;
  return found ? { a: found.a, b: found.b, length: Math.sqrt(bestD2) } : null;
}

const ringsOf = (d: Design): Ring[] => d.flatMap((p) => [p.outer, ...p.holes]);

function ringArea(r: Ring): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}
const designArea = (d: Design): number =>
  d.reduce((s, p) => s + ringArea(p.outer) - p.holes.reduce((h, r) => h + ringArea(r), 0), 0);

function locationOf(p: Polygon): Pt {
  const r = p.outer;
  return {
    x: r.reduce((s, v) => s + v.x, 0) / r.length,
    y: r.reduce((s, v) => s + v.y, 0) / r.length,
  };
}

/**
 * Reconnect every Island to the main piece with a strip of `preset.minBridgeWidthMm`
 * along the shortest segment to the growing connected set, clipped to the Sheet.
 *
 * - No islands: returns `ok` with the Design unchanged and no ops (Req 10.6).
 * - Any island that cannot be bridged inside the Sheet: returns an error listing
 *   the locations of those islands, not a partial Design (Req 10.5).
 */
export function addBridges(design: Design, sheet: SheetBox, preset: MaterialPreset): BridgeResult {
  const { main, islands } = detectIslands(design);
  if (islands.length === 0) return { ok: true, value: { design, ops: [] } };

  const w = preset.minBridgeWidthMm;
  const sheetDesign: Design = [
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
  const eps = 1e-6;
  const inSheet = (p: Pt): boolean =>
    p.x >= -eps && p.y >= -eps && p.x <= sheet.w + eps && p.y <= sheet.h + eps;

  let connected: Design = [main];
  let result = design;
  const ops: BridgeOp[] = [];
  const bad: Pt[] = [];

  for (const island of islands) {
    // An earlier bridge strip may already overlap this island; it is then connected as is.
    const merged = engine.union(connected, [island]);
    if (detectIslands(merged).islands.length === 0) {
      connected = merged;
      continue;
    }
    const seg = shortestSegment(ringsOf([island]), ringsOf(connected));
    let ok = false;
    if (seg && seg.length > 0 && inSheet(seg.a) && inSheet(seg.b)) {
      const { a, b } = seg;
      // Core rectangle of the strip must survive the clip at full width.
      const nx = (-(b.y - a.y) / seg.length) * (w / 2);
      const ny = ((b.x - a.x) / seg.length) * (w / 2);
      const core: Design = [
        {
          outer: [
            { x: a.x + nx, y: a.y + ny },
            { x: b.x + nx, y: b.y + ny },
            { x: b.x - nx, y: b.y - ny },
            { x: a.x - nx, y: a.y - ny },
          ],
          holes: [],
        },
      ];
      const strip = engine.intersect(engine.offsetOpen([a, b], [w / 2, w / 2]), sheetDesign);
      const coreArea = seg.length * w;
      const kept = designArea(engine.intersect(core, sheetDesign));
      // Integer rounding (1e-3 mm grid) shifts each edge of a diagonal core by up to a grid step.
      const roundingSlack = 2 * (seg.length + w) * 2e-3;
      if (kept >= coreArea - roundingSlack) {
        const grown = engine.union(engine.union(connected, [island]), strip);
        if (detectIslands(grown).islands.length === 0) {
          connected = grown;
          result = engine.union(result, strip);
          ops.push({ type: 'bridge', a, b, widthMm: w });
          ok = true;
        }
      }
    }
    if (!ok) bad.push(locationOf(island));
  }

  if (bad.length > 0) {
    const where = bad.map((p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)})`).join(', ');
    return {
      ok: false,
      error: `Cannot reconnect ${bad.length} island(s) inside the sheet at ${where}`,
      offset: 0,
      islands: bad,
    };
  }
  return { ok: true, value: { design: result, ops } };
}
