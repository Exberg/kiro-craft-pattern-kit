import { clipperEngine as engine } from './engine-clipper.js';
import { parseSvgPath } from './shapes.js';
import type { Design, Result, SheetBox } from './types.js';

interface Tag {
  name: string;
  /** Offset of the tag's `<`. */
  start: number;
  attrs: Map<string, { value: string; valueOffset: number }>;
}

const TAG_RE = /<(svg|path)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
const ATTR_RE = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** DOM-free scanner: collects `<svg>` and `<path>` tags with attribute value offsets. */
function scanTags(markup: string): Tag[] {
  const tags: Tag[] = [];
  TAG_RE.lastIndex = 0;
  for (let m = TAG_RE.exec(markup); m; m = TAG_RE.exec(markup)) {
    const body = m[2] ?? '';
    const bodyStart = m.index + 1 + m[1]!.length;
    const attrs: Tag['attrs'] = new Map();
    const re = new RegExp(ATTR_RE.source, 'g');
    for (let a = re.exec(body); a; a = re.exec(body)) {
      const value = a[2] ?? a[3] ?? '';
      const valueOffset = bodyStart + a.index + a[0].length - value.length - 1;
      attrs.set(a[1]!, { value, valueOffset });
    }
    tags.push({ name: m[1]!, start: m.index, attrs });
  }
  return tags;
}

const MM_RE = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*mm\s*$/;

function readMm(tag: Tag, name: 'width' | 'height'): Result<number> {
  const a = tag.attrs.get(name);
  if (!a) return { ok: false, error: `<svg> is missing the ${name} attribute`, offset: tag.start };
  const m = MM_RE.exec(a.value);
  const v = m ? Number(m[1]) : NaN;
  if (!(v > 0) || !Number.isFinite(v)) {
    return {
      ok: false,
      error: `<svg> ${name} must be a positive length in mm, found '${a.value}'`,
      offset: a.valueOffset,
    };
  }
  return { ok: true, value: v };
}

/**
 * Parse a Cutting_SVG (the output of `toCuttingSvg`). The Sheet comes from the
 * root width/height in mm; every `<path d>` is one cut boundary. The Design is
 * the Sheet minus the even-odd union of all cut boundaries. Errors name the
 * path index and the character offset into `markup`.
 */
export function parseCuttingSvg(markup: string): Result<{ sheet: SheetBox; design: Design }> {
  const tags = scanTags(markup);
  const root = tags.find((t) => t.name === 'svg');
  if (!root) return { ok: false, error: 'No <svg> root element found', offset: 0 };
  const w = readMm(root, 'width');
  if (!w.ok) return w;
  const h = readMm(root, 'height');
  if (!h.ok) return h;
  const sheet: SheetBox = { w: w.value, h: h.value };

  const rings: Design = [];
  let index = 0;
  for (const tag of tags) {
    if (tag.name !== 'path') continue;
    const d = tag.attrs.get('d');
    if (!d) {
      return { ok: false, error: `Path ${index} has no d attribute`, offset: tag.start };
    }
    const parsed = parseSvgPath(d.value);
    if (!parsed.ok) {
      return {
        ok: false,
        error: `Path ${index}: ${parsed.error} (at character ${d.valueOffset + parsed.offset})`,
        offset: d.valueOffset + parsed.offset,
      };
    }
    rings.push(...parsed.value);
    index++;
  }

  const sheetRect: Design = [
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
  // Even-odd union of every cut ring, then subtract from the sheet.
  const cuts = engine.union(rings, []);
  return { ok: true, value: { sheet, design: engine.difference(sheetRect, cuts) } };
}
