import { describe, expect, it } from 'vitest';
import { createLog, replay } from '@paper-cut-kit/core';
import { buildPatternSvg } from '../src/export-pipeline';
import { mapScreenToSheet } from '../src/input';
import { carvedRegions, placeLight, regionAt } from '../src/lights';
import { PUMPKIN_SHEET, PUMPKIN_SURFACE } from '../src/mask';
import { nearestWrapX, projectWrap } from '../src/projection';
import { centreLegacyLog, wrapOperations } from '../src/surface-log';

describe('full pumpkin surface', () => {
  it('projects drawing and hit testing to the same place on the front, side, and back', () => {
    for (const rotation of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
      const point = mapScreenToSheet(240, 140, 400, 400, rotation, PUMPKIN_SURFACE, true);
      const screen = projectWrap(point, PUMPKIN_SURFACE, { width: 400, height: 400 }, rotation);
      expect(screen?.x).toBeCloseTo(240);
      expect(screen?.y).toBeCloseTo(140);
    }
    const back = mapScreenToSheet(200, 200, 400, 400, Math.PI, PUMPKIN_SURFACE, true);
    const front = mapScreenToSheet(200, 200, 400, 400, 0, PUMPKIN_SURFACE, true);
    expect(Math.abs(back.x - front.x)).toBe(450);
  });

  it('cuts both sides of the rear seam without cutting across the entire shell', () => {
    const w = PUMPKIN_SURFACE.w;
    expect(nearestWrapX(8, 897, w)).toBe(908);
    const ops = wrapOperations([{ type: 'gouge', lasso: [
      { x: 885, y: 180 }, { x: 915, y: 180 }, { x: 915, y: 220 }, { x: 885, y: 220 },
    ] }], w);
    expect(ops).toHaveLength(2);
    const log = { ...createLog(PUMPKIN_SURFACE, 'pumpkin'), ops };
    const holes = carvedRegions(replay(log).design, log.sheet);
    expect(regionAt(holes, { x: 7, y: 200 })).not.toBeNull();
    expect(regionAt(holes, { x: 893, y: 200 })).not.toBeNull();
    expect(regionAt(holes, { x: 450, y: 200 })).toBeNull();
    const leftCandle = placeLight([], holes, { x: 7, y: 200 }, '#ff9500', w);
    const recoloured = placeLight(leftCandle, holes, { x: 893, y: 200 }, '#3377ff', w);
    expect(recoloured).toEqual([{ x: 893, y: 200, color: '#3377ff' }]);
  });

  it('centres old designs and keeps their printable dimensions', () => {
    const old = createLog(PUMPKIN_SHEET, 'pumpkin');
    old.ops = [{ type: 'gouge', lasso: [{ x: 90, y: 70 }, { x: 170, y: 70 }, { x: 150, y: 120 }] }];
    const current = centreLegacyLog(old, PUMPKIN_SURFACE);
    const { design, etched } = replay(current);
    const svg = buildPatternSvg(design, etched, current.sheet);
    expect(svg).toBe(buildPatternSvg(replay(old).design, [], old.sheet));
  });
});
