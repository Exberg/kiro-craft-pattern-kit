import { describe, expect, it } from 'vitest';
import { applyGouge } from '@paper-cut-kit/core';
import type { Design, Polygon } from '@paper-cut-kit/core';
import { PUMPKIN_SHEET, fullSheetDesign } from '../src/mask';
import { carvedRegions, findScrapedAnchor, placeLight, regionAt, type Light } from '../src/lights';

const square = (x: number, y: number, s: number): Polygon => ({
  outer: [
    { x, y },
    { x: x + s, y },
    { x: x + s, y: y + s },
    { x, y: y + s },
  ],
  holes: [],
});

const carve = (d: Design, x: number, y: number): Design => applyGouge(d, square(x, y, 20), PUMPKIN_SHEET);

describe('lights', () => {
  const solid = fullSheetDesign(PUMPKIN_SHEET);
  const twoHoles = carve(carve(solid, 40, 40), 200, 150);
  const regions = carvedRegions(twoHoles, PUMPKIN_SHEET);

  it('has no carved area on an uncarved pumpkin', () => {
    expect(carvedRegions(solid, PUMPKIN_SHEET)).toEqual([]);
  });

  it('finds the carved area under a point and none on solid pumpkin', () => {
    expect(regions).toHaveLength(2);
    expect(regionAt(regions, { x: 50, y: 50 })).not.toBeNull();
    expect(regionAt(regions, { x: 120, y: 100 })).toBeNull();
  });

  it('refuses to place a candle on solid pumpkin', () => {
    const none: Light[] = [];
    expect(placeLight(none, regions, { x: 120, y: 100 }, '#f00')).toBe(none);
  });

  it('lights the hand-scraped smile when the middle of the dotted guide is on intact skin', () => {
    const templateMiddle = { x: 150, y: 100 };
    const leftScrape = { x: 145, y: 103 };
    const rightScrape = { x: 158, y: 103 };
    const scraped = [square(143, 102, 4), square(157, 102, 4)];
    const targets = carvedRegions(solid, PUMPKIN_SHEET, scraped);
    const lights: Light[] = [];
    expect(placeLight(lights, targets, templateMiddle, '#ff9a2e')).toBe(lights);
    const anchor = findScrapedAnchor(scraped, [rightScrape, templateMiddle, leftScrape], templateMiddle);
    expect(anchor).toBe(leftScrape);
    expect(placeLight(lights, targets, anchor!, '#ff9a2e')).toEqual([{ ...leftScrape, color: '#ff9a2e' }]);
  });

  it('lights each carved area separately', () => {
    let lights: Light[] = [];
    lights = placeLight(lights, regions, { x: 50, y: 50 }, '#ff0000');
    lights = placeLight(lights, regions, { x: 210, y: 160 }, '#0000ff');
    expect(lights.map((l) => l.color)).toEqual(['#ff0000', '#0000ff']);
  });

  it('recolours the area when a candle is placed in an already lit area', () => {
    let lights: Light[] = [];
    lights = placeLight(lights, regions, { x: 50, y: 50 }, '#ff0000');
    lights = placeLight(lights, regions, { x: 55, y: 45 }, '#00ff00');
    expect(lights).toEqual([{ x: 55, y: 45, color: '#00ff00' }]);
  });
});
