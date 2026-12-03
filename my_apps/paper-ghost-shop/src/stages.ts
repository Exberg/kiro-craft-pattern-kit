import type { FoldKind, SheetBox } from '@paper-cut-kit/core';
import type { GuestStyle } from './ghost/guests';
import t11 from './targets/target-1-1.svg?raw';
import t12 from './targets/target-1-2.svg?raw';
import t13 from './targets/target-1-3.svg?raw';
import t21 from './targets/target-2-1.svg?raw';
import t22 from './targets/target-2-2.svg?raw';
import t23 from './targets/target-2-3.svg?raw';
import t31 from './targets/target-3-1.svg?raw';
import t32 from './targets/target-3-2.svg?raw';
import t33 from './targets/target-3-3.svg?raw';

export type NightId = 1 | 2 | 3;
export type OrderId = `${NightId}-${1 | 2 | 3}`;

export interface OrderDef {
  id: OrderId;
  /** Sheet size in mm. */
  sheet: SheetBox;
  kind: FoldKind;
  /** Raw SVG text, imported with ?raw. */
  target: string;
  candleSeconds: number;
  hueShiftDeg: number;
  tint?: string;
  /** The Customer's line. */
  request: string;
  /** Line on Order served. */
  served: string;
  /** Line on Not quite. */
  failed: string;
}

export interface NightDef {
  id: NightId;
  title: string;
  /** Asset name, e.g. 'skin-night-1.png'. */
  skin: string;
  tint: string;
  /** Tradition note for the Fold intro. */
  note: string;
  /** Night 1 only: top strip height in mm that targets must not cut. */
  stringStripMm?: number;
  orders: [OrderDef, OrderDef, OrderDef];
}

const RECT: SheetBox = { w: 240, h: 180 };
const SQUARE: SheetBox = { w: 200, h: 200 };

export const NIGHTS: [NightDef, NightDef, NightDef] = [
  {
    id: 1,
    title: 'Día de Muertos',
    skin: 'skin-night-1.png',
    tint: '#f48fb1',
    note: 'Families hang papel picado for Día de Muertos. Artisans cut it through stacks of tissue with chisels. Folding is the way people make it at home.',
    stringStripMm: 25,
    orders: [
      {
        id: '1-1',
        sheet: RECT,
        kind: 'half',
        target: t11,
        candleSeconds: 120,
        hueShiftDeg: 0,
        request: 'A calavera, please. I had one on my door for years. Hehe.',
        served: 'My grin is back! Rest well, paper friend.',
        failed: 'That skull looks like a potato. Try again.',
      },
      {
        id: '1-2',
        sheet: RECT,
        kind: 'half',
        target: t12,
        candleSeconds: 100,
        hueShiftDeg: 40,
        request: 'Marigolds, to light the way home. Make them petal-y.',
        served: 'Smells like home. Almost.',
        failed: 'These petals are wilting. Again!',
      },
      {
        id: '1-3',
        sheet: RECT,
        kind: 'half',
        target: t13,
        candleSeconds: 90,
        hueShiftDeg: -40,
        request: 'A cross for the altar. Keep the edges neat, mortal. Er, fellow ghost.',
        served: 'Perfect. I can finally float on.',
        failed: 'Crooked! Even I can see that.',
      },
    ],
  },
  {
    id: 2,
    title: 'Halloween',
    skin: 'skin-night-2.png',
    tint: '#2b2b2b',
    note: 'Halloween paper cuts, like bats and jack-o\'-lanterns, are often made by folding paper and cutting through every layer at once.',
    orders: [
      {
        id: '2-1',
        sheet: SQUARE,
        kind: 'half',
        target: t21,
        candleSeconds: 100,
        hueShiftDeg: 0,
        request: 'A bat for my window. Wings wide, please. Ooooh.',
        served: 'Flap flap! Thank you.',
        failed: 'That bat is a blob. Bat-ter luck next time.',
      },
      {
        id: '2-2',
        sheet: SQUARE,
        kind: 'half',
        target: t22,
        candleSeconds: 90,
        hueShiftDeg: 40,
        request: 'Give me a jack-o\'-lantern face. The grumpier, the better.',
        served: 'Wickedly good. I will glow all night.',
        failed: 'He looks friendly. Ew. Recut!',
      },
      {
        id: '2-3',
        sheet: SQUARE,
        kind: 'eighth',
        target: t23,
        candleSeconds: 80,
        hueShiftDeg: -40,
        request: 'A spider web, fine and sticky. Tick tock, candles are melting.',
        served: 'Beautifully tangled. I am caught!',
        failed: 'My web has holes in the wrong places. Again!',
      },
    ],
  },
  {
    id: 3,
    title: 'Hex Signs',
    skin: 'skin-night-3.png',
    tint: '#efe3c8',
    note: 'Pennsylvania Dutch hex signs are a folk tradition of round barn designs. Many people describe them as protection from bad luck, and historians still disagree on whether they were protective or decorative.',
    orders: [
      {
        id: '3-1',
        sheet: SQUARE,
        kind: 'quarter',
        target: t31,
        candleSeconds: 90,
        hueShiftDeg: 0,
        request: 'A four-petal rosette for the barn door. Keep the bad luck out.',
        served: 'The barn is safe. Probably.',
        failed: 'That will not scare off a single crow.',
      },
      {
        id: '3-2',
        sheet: SQUARE,
        kind: 'eighth',
        target: t32,
        candleSeconds: 80,
        hueShiftDeg: 40,
        request: 'An eight-point star. Sharp points, mortal. Sharp.',
        served: 'Shiny and pointy. I approve.',
        failed: 'Those points are sulking. Try again.',
      },
      {
        id: '3-3',
        sheet: SQUARE,
        kind: 'eighth',
        target: t33,
        candleSeconds: 70,
        hueShiftDeg: -40,
        request: 'A double rosette, the fanciest one. Last order, make it count.',
        served: 'Magnificent. Now I can haunt in peace.',
        failed: 'Not fancy enough. One more go!',
      },
    ],
  },
];

/** Guest_Ghosts shipped with the app: 2 per style, each with a fixed seed. */
export const GUESTS: { style: GuestStyle; seed: number }[] = [
  { style: 'dots', seed: 101 },
  { style: 'dots', seed: 202 },
  { style: 'stripes', seed: 303 },
  { style: 'stripes', seed: 404 },
  { style: 'doodle', seed: 505 },
  { style: 'doodle', seed: 606 },
  { style: 'rainbow', seed: 707 },
  { style: 'rainbow', seed: 808 },
];
