// @vitest-environment node
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MANIFEST } from '../src/assets';

// Requirements 20.5, 20.6: every manifest asset is shipped in the production build.
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

describe('build output assets', () => {
  let outDir = '';
  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), 'build-assets-'));
    await build({ root, configFile: join(root, 'vite.config.ts'), logLevel: 'silent', build: { outDir, emptyOutDir: true } });
  }, 120_000);
  afterAll(() => {
    if (outDir) rmSync(outDir, { recursive: true, force: true });
  });

  it('contains every MANIFEST asset by name', () => {
    expect(MANIFEST.length).toBeGreaterThan(0);
    const missing = MANIFEST.filter((e) => !existsSync(join(outDir, e.name))).map((e) => e.name);
    expect(missing).toEqual([]);
  });
}, 120_000);
