import type { Design, Polygon, Pt, Result, Ring } from './types.js';

const NUM_RE = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const ARG_COUNTS: Record<string, number> = {
  m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0,
};
const MAX_DEPTH = 18;

class PathError extends Error {
  constructor(message: string, public offset: number) {
    super(message);
  }
}

/** Distance from p to segment a-b (point distance when a == b). */
function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * Adaptive cubic flattening. A Bézier lies in the convex hull of its control
 * points, so when both inner control points are within tol of the chord the
 * curve deviates from the chord by at most tol. Appends points after p0.
 */
function flattenCubic(
  p0: Pt, p1: Pt, p2: Pt, p3: Pt, tol: number, out: Pt[], depth = 0,
): void {
  if (
    depth >= MAX_DEPTH ||
    (distToSegment(p1, p0, p3) <= tol && distToSegment(p2, p0, p3) <= tol)
  ) {
    out.push(p3);
    return;
  }
  const p01 = mid(p0, p1), p12 = mid(p1, p2), p23 = mid(p2, p3);
  const p012 = mid(p01, p12), p123 = mid(p12, p23);
  const m = mid(p012, p123);
  flattenCubic(p0, p01, p012, m, tol, out, depth + 1);
  flattenCubic(m, p123, p23, p3, tol, out, depth + 1);
}

function flattenQuad(p0: Pt, p1: Pt, p2: Pt, tol: number, out: Pt[]): void {
  // Exact degree elevation to a cubic.
  const c1 = { x: p0.x + (2 / 3) * (p1.x - p0.x), y: p0.y + (2 / 3) * (p1.y - p0.y) };
  const c2 = { x: p2.x + (2 / 3) * (p1.x - p2.x), y: p2.y + (2 / 3) * (p1.y - p2.y) };
  flattenCubic(p0, c1, c2, p2, tol, out);
}

/** SVG arc (endpoint parameterization, SVG 1.1 F.6.5) flattened to points after p0. */
function flattenArc(
  p0: Pt, rxIn: number, ryIn: number, rotDeg: number,
  large: boolean, sweep: boolean, p1: Pt, tol: number, out: Pt[],
): void {
  if (p0.x === p1.x && p0.y === p1.y) return;
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0) {
    out.push(p1);
    return;
  }
  const phi = (rotDeg * Math.PI) / 180;
  const cosP = Math.cos(phi), sinP = Math.sin(phi);
  const dx = (p0.x - p1.x) / 2, dy = (p0.y - p1.y) / 2;
  const x1 = cosP * dx + sinP * dy;
  const y1 = -sinP * dx + cosP * dy;
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  let coef = den === 0 ? 0 : Math.sqrt(Math.max(0, num / den));
  if (large === sweep) coef = -coef;
  const cxp = (coef * rx * y1) / ry;
  const cyp = (-coef * ry * x1) / rx;
  const cx = cosP * cxp - sinP * cyp + (p0.x + p1.x) / 2;
  const cy = sinP * cxp + cosP * cyp + (p0.y + p1.y) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) =>
    Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const theta1 = ang(1, 0, (x1 - cxp) / rx, (y1 - cyp) / ry);
  let dTheta = ang((x1 - cxp) / rx, (y1 - cyp) / ry, (-x1 - cxp) / rx, (-y1 - cyp) / ry);
  if (!sweep && dTheta > 0) dTheta -= 2 * Math.PI;
  else if (sweep && dTheta < 0) dTheta += 2 * Math.PI;

  // Sagitta of a chord spanning step angle s on radius r is r(1 - cos(s/2)).
  const rMax = Math.max(rx, ry);
  const step = tol >= rMax ? Math.PI : 2 * Math.acos(1 - tol / rMax);
  const n = Math.max(1, Math.ceil(Math.abs(dTheta) / step));
  for (let i = 1; i < n; i++) {
    const t = theta1 + (dTheta * i) / n;
    const ex = rx * Math.cos(t), ey = ry * Math.sin(t);
    out.push({ x: cosP * ex - sinP * ey + cx, y: sinP * ex + cosP * ey + cy });
  }
  out.push(p1);
}

function parseRings(d: string, tol: number): Ring[] {
  let i = 0;
  const n = d.length;
  const skipSep = () => {
    while (i < n && /[\s,]/.test(d[i]!)) i++;
  };
  const readNumber = (): number => {
    skipSep();
    NUM_RE.lastIndex = i;
    const m = NUM_RE.exec(d);
    if (!m) {
      throw new PathError(
        i >= n ? 'Unexpected end of path data, expected a number' : `Expected a number but found '${d[i]}'`,
        i,
      );
    }
    i += m[0].length;
    return Number(m[0]);
  };
  const readFlag = (): boolean => {
    skipSep();
    const c = d[i];
    if (c !== '0' && c !== '1') {
      throw new PathError(
        i >= n ? 'Unexpected end of path data, expected an arc flag' : `Expected arc flag 0 or 1 but found '${c}'`,
        i,
      );
    }
    i++;
    return c === '1';
  };

  const rings: Ring[] = [];
  let ring: Ring | null = null;
  let cur: Pt = { x: 0, y: 0 };
  let start: Pt = { x: 0, y: 0 };
  let lastCubicCtrl: Pt | null = null;
  let lastQuadCtrl: Pt | null = null;
  let cmd = '';
  let first = true;

  const finish = () => {
    if (ring) rings.push(ring);
    ring = null;
  };
  const begin = (p: Pt) => {
    finish();
    ring = [p];
    start = p;
    cur = p;
  };
  const addPoints = (pts: Pt[]) => {
    if (!ring) ring = [cur];
    for (const p of pts) ring.push(p);
    cur = pts[pts.length - 1] ?? cur;
  };

  skipSep();
  while (i < n) {
    const c = d[i]!;
    const isCmd = /[A-Za-z]/.test(c);
    if (isCmd) {
      if (!(c.toLowerCase() in ARG_COUNTS)) {
        throw new PathError(`Unknown path command '${c}'`, i);
      }
      cmd = c;
      i++;
    } else if (cmd === '' || cmd.toLowerCase() === 'z') {
      throw new PathError(`Expected a path command but found '${c}'`, i);
    } else if (/[\d.+-]/.test(c)) {
      // implicit repetition of the previous command (M becomes L)
      if (cmd === 'M') cmd = 'L';
      else if (cmd === 'm') cmd = 'l';
    } else {
      throw new PathError(`Unexpected character '${c}'`, i);
    }
    if (first) {
      if (cmd !== 'M' && cmd !== 'm') {
        throw new PathError('Path data must begin with a moveto command', i - 1);
      }
      first = false;
    }

    const rel = cmd === cmd.toLowerCase();
    const lower = cmd.toLowerCase();
    const ox = rel ? cur.x : 0;
    const oy = rel ? cur.y : 0;
    const prevCubic: Pt | null = lastCubicCtrl;
    const prevQuad: Pt | null = lastQuadCtrl;
    lastCubicCtrl = null;
    lastQuadCtrl = null;

    switch (lower) {
      case 'm': {
        const x = readNumber() + ox;
        const y = readNumber() + oy;
        begin({ x, y });
        break;
      }
      case 'l': {
        const x = readNumber() + ox;
        const y = readNumber() + oy;
        addPoints([{ x, y }]);
        break;
      }
      case 'h':
        addPoints([{ x: readNumber() + ox, y: cur.y }]);
        break;
      case 'v':
        addPoints([{ x: cur.x, y: readNumber() + oy }]);
        break;
      case 'c': {
        const p1 = { x: readNumber() + ox, y: readNumber() + oy };
        const p2 = { x: readNumber() + ox, y: readNumber() + oy };
        const p3 = { x: readNumber() + ox, y: readNumber() + oy };
        const pts: Pt[] = [];
        flattenCubic(cur, p1, p2, p3, tol, pts);
        addPoints(pts);
        lastCubicCtrl = p2;
        break;
      }
      case 's': {
        const p1 = prevCubic
          ? { x: 2 * cur.x - prevCubic.x, y: 2 * cur.y - prevCubic.y }
          : cur;
        const p2 = { x: readNumber() + ox, y: readNumber() + oy };
        const p3 = { x: readNumber() + ox, y: readNumber() + oy };
        const pts: Pt[] = [];
        flattenCubic(cur, p1, p2, p3, tol, pts);
        addPoints(pts);
        lastCubicCtrl = p2;
        break;
      }
      case 'q': {
        const p1 = { x: readNumber() + ox, y: readNumber() + oy };
        const p2 = { x: readNumber() + ox, y: readNumber() + oy };
        const pts: Pt[] = [];
        flattenQuad(cur, p1, p2, tol, pts);
        addPoints(pts);
        lastQuadCtrl = p1;
        break;
      }
      case 't': {
        const p1: Pt = prevQuad
          ? { x: 2 * cur.x - prevQuad.x, y: 2 * cur.y - prevQuad.y }
          : cur;
        const p2 = { x: readNumber() + ox, y: readNumber() + oy };
        const pts: Pt[] = [];
        flattenQuad(cur, p1, p2, tol, pts);
        addPoints(pts);
        lastQuadCtrl = p1;
        break;
      }
      case 'a': {
        const rx = readNumber();
        const ry = readNumber();
        const rot = readNumber();
        const large = readFlag();
        const sweep = readFlag();
        const p1 = { x: readNumber() + ox, y: readNumber() + oy };
        const pts: Pt[] = [];
        flattenArc(cur, rx, ry, rot, large, sweep, p1, tol, pts);
        addPoints(pts);
        break;
      }
      case 'z': {
        finish();
        cur = start;
        break;
      }
    }
    skipSep();
  }
  finish();
  return rings;
}

/** Drop a repeated closing vertex and consecutive duplicates. */
function cleanRing(r: Ring): Ring {
  const out: Ring = [];
  for (const p of r) {
    const last = out[out.length - 1];
    if (!last || last.x !== p.x || last.y !== p.y) out.push(p);
  }
  while (out.length > 1) {
    const a = out[0]!, b = out[out.length - 1]!;
    if (a.x === b.x && a.y === b.y) out.pop();
    else break;
  }
  return out;
}

/**
 * Parse SVG path data (M L H V C S Q T A Z, absolute and relative) into a
 * Design. Each subpath becomes one closed ring (an implicit close is applied)
 * and is returned as a Polygon with no holes; subpaths with fewer than three
 * distinct vertices are dropped. Curves are flattened so chord deviation is at
 * most `flattenTolMm`. Units are taken as mm.
 */
export function parseSvgPath(d: string, flattenTolMm = 0.05): Result<Design> {
  if (!(flattenTolMm > 0) || !Number.isFinite(flattenTolMm)) {
    return { ok: false, error: 'flattenTolMm must be a positive number', offset: 0 };
  }
  try {
    const design: Design = [];
    for (const raw of parseRings(d, flattenTolMm)) {
      const ring = cleanRing(raw);
      if (ring.length >= 3) design.push({ outer: ring, holes: [] });
    }
    return { ok: true, value: design };
  } catch (e) {
    if (e instanceof PathError) return { ok: false, error: e.message, offset: e.offset };
    throw e;
  }
}

/**
 * Build a closed polygon from sheet-mm points, keeping every vertex. A
 * trailing point equal to the first is treated as the closing vertex and is
 * not repeated. On failure, `offset` is the index of the offending point.
 */
export function parsePolygon(points: Pt[]): Result<Polygon> {
  for (let k = 0; k < points.length; k++) {
    const p = points[k]!;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      return { ok: false, error: `Point ${k} has a non-finite coordinate`, offset: k };
    }
  }
  const ring = points.map((p) => ({ x: p.x, y: p.y }));
  const a = ring[0], b = ring[ring.length - 1];
  if (ring.length > 1 && a && b && a.x === b.x && a.y === b.y) ring.pop();
  if (ring.length < 3) {
    return { ok: false, error: 'A polygon needs at least 3 vertices', offset: points.length };
  }
  return { ok: true, value: { outer: ring, holes: [] } };
}
