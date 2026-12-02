// Generates original procedural placeholder PNGs using only node:zlib and node:fs.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
mkdirSync(outDir, { recursive: true });

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
};
function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Deterministic PRNG so output is reproducible.
let seed = 1234567;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));

function pumpkin(w, h) {
  const buf = Buffer.alloc(w * h * 4);
  const streak = Array.from({ length: w }, () => (rand() - 0.5) * 40);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ribs = Math.sin((x / w) * Math.PI * 16) * 14;
      const d = streak[x] + ribs + (rand() - 0.5) * 24;
      const i = (y * w + x) * 4;
      buf[i] = clamp(226 + d); buf[i + 1] = clamp(112 + d * 0.6); buf[i + 2] = clamp(24 + d * 0.2); buf[i + 3] = 255;
    }
  }
  return encodePng(w, h, buf);
}

function candle(w, h) {
  const buf = Buffer.alloc(w * h * 4);
  const cx = (w - 1) / 2, cy = (h - 1) / 2, r = Math.min(w, h) / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = Math.min(1, Math.hypot(x - cx, y - cy) / r);
      const a = Math.pow(1 - t, 2);
      const i = (y * w + x) * 4;
      buf[i] = 255; buf[i + 1] = clamp(210 - 110 * t); buf[i + 2] = clamp(120 - 90 * t); buf[i + 3] = clamp(255 * a);
    }
  }
  return encodePng(w, h, buf);
}

writeFileSync(join(outDir, 'pumpkin-skin.png'), pumpkin(256, 256));
writeFileSync(join(outDir, 'candle-glow.png'), candle(256, 256));
console.log('wrote pumpkin-skin.png, candle-glow.png');
