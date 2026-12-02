import { describe, expect, it } from 'vitest';
import {
  CARVABLE_LAT,
  CARVABLE_LON,
  RAD50,
  RAD60,
  clampToCarvable,
  screenToSurface,
  surfaceToStencil,
} from '../src/projection';

const viewport = { width: 800, height: 800 };
const sheet = { w: 300, h: 250 };

describe('screenToSurface', () => {
  it('maps the center pixel to (viewRot, 0)', () => {
    for (const viewRot of [0, 0.7, -1.2]) {
      const p = screenToSurface(400, 400, viewport, viewRot);
      expect(p).not.toBeNull();
      expect(p!.lon).toBeCloseTo(viewRot, 10);
      expect(p!.lat).toBeCloseTo(0, 10);
    }
  });

  it('returns null for points outside the disc', () => {
    expect(screenToSurface(0, 0, viewport, 0)).toBeNull();
    expect(screenToSurface(800, 800, viewport, 0)).toBeNull();
    expect(screenToSurface(-10, 400, viewport, 0)).toBeNull();
    expect(screenToSurface(400, 900, viewport, 0)).toBeNull();
    expect(screenToSurface(Number.NaN, 400, viewport, 0)).toBeNull();
  });

  it('returns a point on the disc edge and signs follow screen direction', () => {
    const right = screenToSurface(800, 400, viewport, 0);
    expect(right!.lon).toBeCloseTo(Math.PI / 2, 10);
    const top = screenToSurface(400, 0, viewport, 0);
    expect(top!.lat).toBeCloseTo(Math.PI / 2, 10);
  });
});

describe('clampToCarvable', () => {
  it('leaves interior points unchanged', () => {
    expect(clampToCarvable(0.3, -0.2)).toEqual({ lon: 0.3, lat: -0.2 });
  });

  it('clamps points outside the region to its boundary', () => {
    expect(clampToCarvable(2, 1)).toEqual({ lon: CARVABLE_LON, lat: CARVABLE_LAT });
    expect(clampToCarvable(-2, -1)).toEqual({ lon: -CARVABLE_LON, lat: -CARVABLE_LAT });
    expect(clampToCarvable(0.1, 1.4)).toEqual({ lon: 0.1, lat: CARVABLE_LAT });
  });

  it('wraps longitude before clamping (view rotation past ±π)', () => {
    // 2π + 0.2 wraps to 0.2, which is inside the region.
    expect(clampToCarvable(2 * Math.PI + 0.2, 0).lon).toBeCloseTo(0.2, 10);
    // 3π/2 wraps to -π/2, which clamps to the west edge.
    expect(clampToCarvable((3 * Math.PI) / 2, 0).lon).toBe(-CARVABLE_LON);
  });
});

describe('surfaceToStencil', () => {
  it('sends (±60°, ±50°) to the Sheet corners (top-left origin, north up)', () => {
    const tl = surfaceToStencil(-RAD60, RAD50, sheet);
    const tr = surfaceToStencil(RAD60, RAD50, sheet);
    const bl = surfaceToStencil(-RAD60, -RAD50, sheet);
    const br = surfaceToStencil(RAD60, -RAD50, sheet);
    expect(tl.x).toBeCloseTo(0, 9);
    expect(tl.y).toBeCloseTo(0, 9);
    expect(tr.x).toBeCloseTo(sheet.w, 9);
    expect(tr.y).toBeCloseTo(0, 9);
    expect(bl.x).toBeCloseTo(0, 9);
    expect(bl.y).toBeCloseTo(sheet.h, 9);
    expect(br.x).toBeCloseTo(sheet.w, 9);
    expect(br.y).toBeCloseTo(sheet.h, 9);
  });

  it('sends (0, 0) to the Sheet center', () => {
    const c = surfaceToStencil(0, 0, sheet);
    expect(c.x).toBeCloseTo(sheet.w / 2, 9);
    expect(c.y).toBeCloseTo(sheet.h / 2, 9);
  });

  it('keeps clamped samples within the Sheet', () => {
    const c = clampToCarvable(3, 2);
    const p = surfaceToStencil(c.lon, c.lat, sheet);
    expect(p.x).toBeGreaterThanOrEqual(-1e-9);
    expect(p.x).toBeLessThanOrEqual(sheet.w + 1e-9);
    expect(p.y).toBeGreaterThanOrEqual(-1e-9);
    expect(p.y).toBeLessThanOrEqual(sheet.h + 1e-9);
  });
});
