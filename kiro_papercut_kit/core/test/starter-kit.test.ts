import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');

describe('Starter_Kit structure', () => {
  it('ships no MCP server, MCP config, or validate hook', () => {
    expect(existsSync(join(ROOT, 'kiro_papercut_kit/mcp'))).toBe(false);
    expect(existsSync(join(ROOT, '.kiro/settings/mcp.json'))).toBe(false);
    expect(existsSync(join(ROOT, '.kiro/hooks/validate-on-save.kiro.hook'))).toBe(false);
  });

  it('pnpm-workspace.yaml lists both globs (Req 1.3)', () => {
    const globs = [...read('pnpm-workspace.yaml').matchAll(/^\s*-\s*["']?([^"'\s]+)["']?\s*$/gm)].map((m) => m[1]);
    expect(globs).toEqual(expect.arrayContaining(['kiro_papercut_kit/*', 'my_apps/*']));
  });
});
