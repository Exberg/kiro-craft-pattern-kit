/**
 * Generates src/targets/target-N-M.svg. The output is static SVG in sheet mm.
 * Run: pnpm --filter paper-ghost-shop exec tsx scripts/make-targets.ts
 *
 * Each design is written in local coordinates (u = distance right of the fold
 * center, v = y) and clipped to the Order's folded region, so shapes that
 * straddle a fold edge end exactly on it.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type P = [number, number];
type Poly = P[];
/** Half-plane a*x + b*y + c >= 0. */
type HalfPlane = [number, number, number];

const DEG = Math.PI / 180;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'targets');

function clip(poly: Poly, [a, b, c]: HalfPlane): Poly {
  const out: Poly = [];
  const f = (p: P) => a * p[0] + b * p[1] + c;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    const fp = f(p);
    const fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) {
      const t = fp / (fp - fq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

function clipAll(poly: Poly, region: HalfPlane[]): Poly | null {
  let r = poly;
  for (const h of region) {
    r = clip(r, h);
    if (r.length < 3) return null;
  }
  return r;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

function pathData(polys: Poly[]): string {
  return polys
    .map((poly) => {
      const pts = poly.map(([x, y]) => `${round(x)} ${round(y)}`);
      return `M${pts.join(' L')} Z`;
    })
    .join(' ');
}

function svg(sheet: { w: number; h: number }, title: string, polys: Poly[]): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheet.w} ${sheet.h}" ` +
    `width="${sheet.w}mm" height="${sheet.h}mm"><title>${title}</title>` +
    `<path d="${pathData(polys)}"/></svg>\n`
  );
}

// ---- shape helpers (all points are absolute sheet mm) ----

const circle = (cx: number, cy: number, r: number, n = 32): Poly =>
  Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI)] as P);

const diamond = (cx: number, cy: number, r: number): Poly => [
  [cx, cy - r],
  [cx + r, cy],
  [cx, cy + r],
  [cx - r, cy],
];

function star(cx: number, cy: number, points: number, rOuter: number, rInner: number, rot = -90): Poly {
  const out: Poly = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = (rot + (i * 180) / points) * DEG;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

/** Teardrop petal from radius r0 to r1 along direction `deg`, with max half-width `hw`. */
function petal(cx: number, cy: number, deg: number, r0: number, r1: number, hw: number, n = 14): Poly {
  const d = deg * DEG;
  const ux = Math.cos(d), uy = Math.sin(d);
  const nx = -uy, ny = ux;
  const side = (sign: number): P[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const s = i / n;
      const w = hw * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.75)), 0.9);
      const r = r0 + (r1 - r0) * s;
      return [cx + ux * r + nx * w * sign, cy + uy * r + ny * w * sign] as P;
    });
  const a = side(1);
  const b = side(-1).reverse();
  return [...a, ...b.slice(1, -1)];
}

/** Annular arc from angle a0 to a1 (degrees) between radii rIn and rOut. */
function arcBand(cx: number, cy: number, rIn: number, rOut: number, a0: number, a1: number): Poly {
  const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) / 4));
  const outer = Array.from({ length: n + 1 }, (_, i) => {
    const a = (a0 + ((a1 - a0) * i) / n) * DEG;
    return [cx + rOut * Math.cos(a), cy + rOut * Math.sin(a)] as P;
  });
  const inner = Array.from({ length: n + 1 }, (_, i) => {
    const a = (a1 + ((a0 - a1) * i) / n) * DEG;
    return [cx + rIn * Math.cos(a), cy + rIn * Math.sin(a)] as P;
  });
  return [...outer, ...inner];
}

/** Triangular notch on a straight sheet edge. `at` runs along the edge. */
function notch(edge: 'right' | 'bottom' | 'left', sheet: { w: number; h: number }, at: number, base: number, depth: number): Poly {
  if (edge === 'right') return [[sheet.w, at - base / 2], [sheet.w - depth, at], [sheet.w, at + base / 2]];
  if (edge === 'bottom') return [[at - base / 2, sheet.h], [at, sheet.h - depth], [at + base / 2, sheet.h]];
  return [[0, at - base / 2], [depth, at], [0, at + base / 2]];
}

function range(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let v = from; v <= to + 1e-9; v += step) out.push(v);
  return out;
}

// ---- Night 1: 240 x 180, half fold, fold at x = 120, strip y < 25 off limits ----

const S1 = { w: 240, h: 180 };
const R1: HalfPlane[] = [[1, 0, -120], [-1, 0, 240], [0, 1, -26], [0, -1, 180]];

function fringe1(): Poly[] {
  const out: Poly[] = [];
  for (const v of range(44, 164, 15)) out.push(notch('right', S1, v, 10, 8));
  for (const u of range(135, 225, 15)) out.push(notch('bottom', S1, u, 10, 8));
  return out;
}

function night1(): Record<string, Poly[]> {
  const cx = 120;

  // 1-1 calavera
  const skull: Poly[] = [];
  const sx = cx, sy = 98;
  for (const a of range(-90, 90, 30)) skull.push(arcBand(sx, sy, 54, 59, a - 10, a + 10));
  skull.push(circle(sx + 25, sy - 10, 13));
  skull.push([[sx - 7, sy + 8], [sx + 7, sy + 8], [sx, sy - 6]]);
  skull.push([[sx - 7, sy + 24], [sx + 7, sy + 24], [sx, sy + 9]]);
  for (const u of range(0, 22, 11)) skull.push([[sx + u - 2.5, sy + 30], [sx + u + 2.5, sy + 30], [sx + u + 2.5, sy + 42], [sx + u - 2.5, sy + 42]]);
  skull.push(circle(sx + 14, sy - 38, 3, 16), circle(sx + 28, sy - 34, 3, 16));
  skull.push(diamond(sx + 72, sy - 10, 5));
  skull.push(diamond(sx + 72, sy + 30, 5));

  // 1-2 marigold
  const mx = cx, my = 103;
  const mari: Poly[] = [];
  for (const a of range(-90, 90, 30)) mari.push(petal(mx, my, a, 10, 42, 5.5));
  for (const a of range(-75, 75, 30)) mari.push(petal(mx, my, a, 48, 70, 8));
  for (const a of range(-60, 60, 30)) mari.push(circle(mx + 76 * Math.cos(a * DEG), my + 76 * Math.sin(a * DEG), 2.5, 12));

  // 1-3 cross, right half
  const half: P[] = [
    [0, 34], [13, 34], [8, 46], [8, 76], [40, 76], [40, 68], [48, 68], [48, 96], [40, 96], [40, 88], [8, 88], [8, 140], [13, 152], [0, 152],
  ];
  const cross: Poly[] = [half.map(([u, v]) => [cx + u, v] as P)];
  cross.push(diamond(cx + 28, 48, 7), diamond(cx + 28, 128, 7));
  cross.push(circle(cx + 70, 82, 5), circle(cx + 92, 82, 3), circle(cx + 70, 130, 4));
  for (const u of [24, 48]) cross.push(circle(cx + u, 156, 3, 12));

  const wrap = (shapes: Poly[]) => [...shapes, ...fringe1()].map((p) => clipAll(p, R1)).filter((p): p is Poly => p !== null);
  return { '1-1': wrap(skull), '1-2': wrap(mari), '1-3': wrap(cross) };
}

// ---- Night 2 and 3: 200 x 200 ----

const S2 = { w: 200, h: 200 };
const HALF2: HalfPlane[] = [[1, 0, -100], [-1, 0, 200], [0, 1, -1], [0, -1, 199]];
const QUARTER: HalfPlane[] = [[1, 0, -100], [-1, 0, 200], [0, 1, -100], [0, -1, 200]];
const EIGHTH: HalfPlane[] = [[1, 0, -100], [-1, 1, 0], [0, -1, 200]];

function night2(): Record<string, Poly[]> {
  const cx = 100;
  const at = (poly: P[]): Poly => poly.map(([u, v]) => [cx + u, v] as P);
  const wrap = (shapes: Poly[]) => shapes.map((p) => clipAll(p, HALF2)).filter((p): p is Poly => p !== null);

  // 2-1 bat window
  const bat = at([
    [0, 74], [3, 74], [6, 63], [9, 75], [13, 80], [30, 64], [55, 58], [84, 66], [78, 82], [74, 96], [65, 86], [59, 102], [48, 90], [40, 106],
    [28, 96], [14, 106], [8, 112], [6, 126], [0, 126],
  ]);
  const frame: Poly[] = [];
  for (const u of range(0, 72, 18)) frame.push([[cx + u - 6, 12], [cx + u + 6, 12], [cx + u + 6, 16], [cx + u - 6, 16]]);
  for (const u of range(0, 72, 18)) frame.push([[cx + u - 6, 184], [cx + u + 6, 184], [cx + u + 6, 188], [cx + u - 6, 188]]);
  for (const v of range(40, 160, 24)) frame.push([[cx + 90, v - 7], [cx + 94, v - 7], [cx + 94, v + 7], [cx + 90, v + 7]]);
  const stars = [[34, 34], [70, 36], [70, 156], [34, 160]].map(([u, v]) => star(cx + u!, v!, 4, 8, 2.5));
  const batNight = wrap([bat, ...frame, ...stars]);

  // 2-2 jack-o'-lantern face
  const eye = at([[12, 100], [42, 100], [42, 74]]);
  const nose = at([[-8, 118], [8, 118], [0, 104]]);
  const mouth = at([
    [0, 128], [10, 128], [14, 122], [20, 128], [30, 126], [34, 120], [40, 126], [50, 118], [46, 140], [38, 150], [30, 144], [24, 152], [16, 146],
    [10, 154], [0, 154],
  ]);
  const stem = at([[-8, 10], [8, 10], [6, 36], [-6, 36]]);
  const ring: Poly[] = [];
  for (const a of range(-90, 90, 30)) ring.push(arcBand(cx, 112, 68, 72, a - 9, a + 9));
  const pumpkin = wrap([eye, nose, mouth, stem, ...ring]);

  // 2-3 spider web (eighth fold). Threads are paper, cells are holes.
  const wx = 100, wy = 100, t = 3;
  const rings = [12, 30, 48, 66, 84, 102, 120];
  const web: Poly[] = [];
  const phiLo = (r: number) => 45 + Math.asin(t / 2 / r) / DEG;
  const phiHi = (r: number) => Math.acos(t / 2 / r) / DEG;
  const arc = (r: number, up: boolean): P[] => {
    const lo = phiLo(r), hi = phiHi(r), n = 10;
    const pts = Array.from({ length: n + 1 }, (_, i) => {
      const a = (lo + ((hi - lo) * i) / n) * DEG;
      return [wx + r * Math.cos(a), wy + r * Math.sin(a)] as P;
    });
    return up ? pts : pts.reverse();
  };
  for (let i = 0; i < rings.length; i++) {
    const inner = rings[i]! + t / 2;
    const outer = (rings[i + 1] ?? 140) - t / 2;
    web.push([...arc(inner, true), ...arc(outer, false)]);
  }
  const webNight = web
    .map((p) => clipAll(p, [...EIGHTH, [0, -1, 194]]))
    .filter((p): p is Poly => p !== null);

  return { '2-1': batNight, '2-2': pumpkin, '2-3': webNight };
}

function night3(): Record<string, Poly[]> {
  const c = 100;

  // 3-1 four-petal rosette (quarter fold)
  const rose: Poly[] = [petal(c, c, 45, 14, 72, 17)];
  for (const a of [0, 90]) rose.push(circle(c + 62 * Math.cos(a * DEG), c + 62 * Math.sin(a * DEG), 4, 14));
  for (const a of [0, 30, 60, 90]) rose.push(arcBand(c, c, 86, 90, a - 8, a + 8));
  rose.push(diamond(182, 182, 7));
  for (const v of [130, 150, 170]) rose.push(notch('right', S2, v, 8, 6));
  for (const u of [130, 150, 170]) rose.push(notch('bottom', S2, u, 8, 6));
  const rosette = rose.map((p) => clipAll(p, QUARTER)).filter((p): p is Poly => p !== null);

  // 3-2 8-point star (eighth fold)
  const stars: Poly[] = [star(c, c, 8, 75, 32, 90)];
  for (const a of [45, 67.5, 90]) stars.push(circle(c + 84 * Math.cos(a * DEG), c + 84 * Math.sin(a * DEG), 3.5, 14));
  for (const u of [100, 125, 150, 175]) stars.push(notch('bottom', S2, u, 12, 7));
  const starNight = stars.map((p) => clipAll(p, EIGHTH)).filter((p): p is Poly => p !== null);

  // 3-3 double rosette (eighth fold)
  const dbl: Poly[] = [];
  for (const a of [45, 90]) dbl.push(petal(c, c, a, 12, 44, 8));
  dbl.push(petal(c, c, 67.5, 47, 80, 11));
  for (const a of [45, 90]) dbl.push(circle(c + 70 * Math.cos(a * DEG), c + 70 * Math.sin(a * DEG), 3.5, 14));
  for (const a of [45, 67.5, 90]) dbl.push(arcBand(c, c, 88, 92, a - 8, a + 8));
  const double = dbl.map((p) => clipAll(p, EIGHTH)).filter((p): p is Poly => p !== null);

  return { '3-1': rosette, '3-2': starNight, '3-3': double };
}

const titles: Record<string, string> = {
  '1-1': 'Calavera', '1-2': 'Marigold', '1-3': 'Cross',
  '2-1': 'Bat window', '2-2': "Jack-o'-lantern face", '2-3': 'Spider web',
  '3-1': 'Four-petal rosette', '3-2': 'Eight-point star', '3-3': 'Double rosette',
};

mkdirSync(OUT, { recursive: true });
const all = { ...night1(), ...night2(), ...night3() };
for (const [id, polys] of Object.entries(all)) {
  const sheet = id.startsWith('1') ? S1 : S2;
  writeFileSync(join(OUT, `target-${id}.svg`), svg(sheet, titles[id]!, polys));
  console.log(`target-${id}.svg: ${polys.length} shapes`);
}
