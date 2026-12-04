import type { FoldKind, SheetBox } from './core/index.js';
import type { GuestStyle } from './ghost/guests.js';

export type NightId = 1 | 2 | 3;
export type OrderId = `${NightId}-${1 | 2 | 3}`;

export interface Difficulty {
  passScore: number;
  cutToleranceMm: number;
}

export function orderDifficulty(id: OrderId): Difficulty {
  return { ...DIFFICULTY_BY_NIGHT[id[0] as `${NightId}`], ...DIFFICULTY_BY_ORDER[id] };
}

const DIFFICULTY_BY_NIGHT: Record<`${NightId}`, Difficulty> = {
  1: { passScore: 0.4, cutToleranceMm: 9 },
  2: { passScore: 0.45, cutToleranceMm: 7 },
  3: { passScore: 0.5, cutToleranceMm: 6 },
};

/** Per-Order overrides. The first paper has the most small holes and doubles as the tutorial. */
const DIFFICULTY_BY_ORDER: Partial<Record<OrderId, Partial<Difficulty>>> = {
  '1-1': { passScore: 0.35 },
};

export interface OrderDef {
  id: OrderId;
  /** Sheet size in mm. */
  sheet: SheetBox;
  kind: FoldKind;
  title: string;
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
        title: 'Calavera',
        candleSeconds: 180,
        hueShiftDeg: 0,
        request: 'A calavera, please. I had one on my door for years. Hehe.',
        served: 'My grin is back! Rest well, paper friend.',
        failed: 'Start with the eyes, nose, and teeth. Add the border once the face takes shape.',
      },
      {
        id: '1-3',
        sheet: RECT,
        kind: 'half',
        title: 'Cross',
        candleSeconds: 150,
        hueShiftDeg: -40,
        request: 'A cross for the altar. Keep the edges neat, mortal. Er, fellow ghost.',
        served: 'Perfect. I can finally float on.',
        failed: 'Cut the cross first, then add the small shapes around it.',
      },
      {
        id: '1-2',
        sheet: RECT,
        kind: 'half',
        title: 'Marigold',
        candleSeconds: 135,
        hueShiftDeg: 40,
        request: 'Marigolds, to light the way home. Make them petal-y.',
        served: 'Smells like home. Almost.',
        failed: 'Try the large petals first. Use the target to space them out.',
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
        title: 'Bat window',
        candleSeconds: 135,
        hueShiftDeg: 0,
        request: 'A bat for my window. Wings wide, please. Ooooh.',
        served: 'Flap flap! Thank you.',
        failed: 'That bat is a blob. Cut the wide wings first, then the window frame.',
      },
      {
        id: '2-2',
        sheet: SQUARE,
        kind: 'half',
        title: "Jack-o'-lantern face",
        candleSeconds: 125,
        hueShiftDeg: 40,
        request: 'Give me a jack-o\'-lantern face. The grumpier, the better.',
        served: 'Wickedly good. I will glow all night.',
        failed: 'He looks friendly. Ew. Give him triangle eyes and a jagged grin.',
      },
      {
        id: '2-3',
        sheet: SQUARE,
        kind: 'eighth',
        title: 'Spider web',
        candleSeconds: 115,
        hueShiftDeg: -40,
        request: 'A spider web, fine and sticky. Tick tock, candles are melting.',
        served: 'Beautifully tangled. I am caught!',
        failed: 'My web has holes in the wrong places. Cut the gaps between the threads, not the threads.',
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
        title: 'Four-petal rosette',
        candleSeconds: 115,
        hueShiftDeg: 0,
        request: 'A four-petal rosette for the barn door. Keep the bad luck out.',
        served: 'The barn is safe. Probably.',
        failed: 'That will not scare off a single crow. Start with the petal, then the ring around it.',
      },
      {
        id: '3-2',
        sheet: SQUARE,
        kind: 'eighth',
        title: 'Eight-point star',
        candleSeconds: 105,
        hueShiftDeg: 40,
        request: 'An eight-point star. Sharp points, apprentice. Sharp.',
        served: 'Shiny and pointy. I approve.',
        failed: 'Those points are sulking. Cut one sharp point from the center out.',
      },
      {
        id: '3-3',
        sheet: SQUARE,
        kind: 'eighth',
        title: 'Double rosette',
        candleSeconds: 95,
        hueShiftDeg: -40,
        request: 'A double rosette, the fanciest one. Last order, make it count.',
        served: 'Magnificent. Now I can haunt in peace.',
        failed: 'Not fancy enough. Cut the small inner petals, then the big outer ones.',
      },
    ],
  },
];

export const ORDER_IDS = NIGHTS.flatMap((night) => night.orders.map((order) => order.id));

export function isOrderId(value: unknown): value is OrderId {
  return ORDER_IDS.includes(value as OrderId);
}

export function findOrder(id: OrderId) {
  for (const night of NIGHTS) {
    for (const [index, order] of night.orders.entries()) {
      if (order.id === id) return { night, order, position: index + 1 };
    }
  }
  throw new Error(`Unknown order ${id}`);
}

export function targetFilename(id: OrderId): string {
  return `target-${id}.svg`;
}

/** Sample guests shown when there are fewer than nine community ghosts. */
export const GUESTS: { style: GuestStyle; seed: number }[] = [
  { style: 'dots', seed: 101 },
  { style: 'dots', seed: 202 },
  { style: 'stripes', seed: 303 },
  { style: 'stripes', seed: 404 },
  { style: 'doodle', seed: 505 },
  { style: 'doodle', seed: 606 },
  { style: 'rainbow', seed: 707 },
  { style: 'rainbow', seed: 808 },
  { style: 'doodle', seed: 909 },
];
