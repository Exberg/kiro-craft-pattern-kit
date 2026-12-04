// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Vercel compiles api/*.ts file by file without rewriting import paths, and the package is
// "type": "module", so Node needs explicit extensions or the function fails to load.
const ENTRY = resolve('api/leaderboard.ts');
// `import type` statements are erased at compile time, so they are skipped.
const RELATIVE_IMPORT = /^(?:import|export)(?!\s+type\b)[^;]*?from\s+'(\.\.?\/[^']+)'|import\s*\(\s*'(\.\.?\/[^']+)'/gm;

function walk(file: string, seen: Set<string>, bad: string[]): void {
  if (seen.has(file)) return;
  seen.add(file);
  for (const [, staticSpec, dynamicSpec] of readFileSync(file, 'utf8').matchAll(RELATIVE_IMPORT)) {
    const spec = (staticSpec ?? dynamicSpec)!;
    if (!spec.endsWith('.js')) {
      bad.push(`${relative('.', file)}: '${spec}'`);
      continue;
    }
    const target = resolve(dirname(file), spec.replace(/\.js$/, '.ts'));
    if (existsSync(target)) walk(target, seen, bad);
  }
}

describe('Vercel leaderboard function', () => {
  it('uses .js extensions on every relative import it loads', () => {
    const bad: string[] = [];
    walk(ENTRY, new Set(), bad);
    expect(bad, 'Add .js (or /index.js) to these imports').toEqual([]);
  });
});
