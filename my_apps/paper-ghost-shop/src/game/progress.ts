import type { FoldKind } from '@paper-cut-kit/core';
import { NIGHTS } from '../stages';
import type { NightId, OrderId } from '../stages';

export interface Progress {
  version: 1;
  /** 64 x 64 PNG data URL, or null before the ghost is drawn. */
  skin: string | null;
  /** Served Order ids, e.g. "1-2". */
  served: OrderId[];
  seenFolds: FoldKind[];
  tutorialDone: boolean;
}

const FOLD_KINDS: readonly FoldKind[] = ['half', 'quarter', 'eighth'];
const SKIN_PREFIX = 'data:image/png;base64,';
const ALL_ORDER_IDS: ReadonlySet<string> = new Set(
  NIGHTS.flatMap((n) => n.orders.map((o) => o.id as string)),
);

export function freshProgress(): Progress {
  return { version: 1, skin: null, served: [], seenFolds: [], tutorialDone: false };
}

/** Parses saved Progress. Returns a fresh Progress on any error. */
export function parseProgress(json: string | null): Progress {
  if (json === null) return freshProgress();
  try {
    const raw: unknown = JSON.parse(json);
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return freshProgress();
    const r = raw as Record<string, unknown>;
    if (r.version !== 1) return freshProgress();
    if (r.skin !== null && !(typeof r.skin === 'string' && r.skin.startsWith(SKIN_PREFIX))) {
      return freshProgress();
    }
    if (!Array.isArray(r.served) || !Array.isArray(r.seenFolds)) return freshProgress();
    if (typeof r.tutorialDone !== 'boolean') return freshProgress();

    const served: OrderId[] = [];
    for (const id of r.served) {
      if (typeof id !== 'string') return freshProgress();
      if (ALL_ORDER_IDS.has(id) && !served.includes(id as OrderId)) served.push(id as OrderId);
    }
    const seenFolds: FoldKind[] = [];
    for (const k of r.seenFolds) {
      if (!FOLD_KINDS.includes(k as FoldKind)) return freshProgress();
      if (!seenFolds.includes(k as FoldKind)) seenFolds.push(k as FoldKind);
    }
    return { version: 1, skin: r.skin, served, seenFolds, tutorialDone: r.tutorialDone };
  } catch {
    return freshProgress();
  }
}

/** Night 1 is always unlocked. Night n is unlocked when every Order of Night n - 1 is served. */
export function unlockedNights(p: Progress): NightId[] {
  const out: NightId[] = [];
  let prev: (typeof NIGHTS)[number] | undefined;
  for (const night of NIGHTS) {
    if (prev === undefined || prev.orders.every((o) => p.served.includes(o.id))) {
      out.push(night.id);
    } else {
      break;
    }
    prev = night;
  }
  return out;
}

/** The first unserved Order of the Night, or its first Order when all are served. */
export function firstOrderToPlay(p: Progress, night: NightId): OrderId {
  // NightId is 1..NIGHTS.length and every Night has at least one Order.
  const orders = NIGHTS[night - 1]!.orders;
  return (orders.find((o) => !p.served.includes(o.id)) ?? orders[0]!).id;
}

export function servedCount(p: Progress): number {
  return p.served.length;
}
