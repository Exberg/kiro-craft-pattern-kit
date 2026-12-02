import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');

const SKILLS = ['add-cut-tool', 'new-papercut-app', 'tune-craft-rules'];

describe('Starter_Kit structure', () => {
  it('has exactly three Kiro_Skills, each with name equal to its folder (Req 23.1, 23.6)', () => {
    const dir = join(ROOT, '.kiro/skills');
    const folders = readdirSync(dir).filter((f) => statSync(join(dir, f)).isDirectory());
    expect(folders.sort()).toEqual(SKILLS);
    for (const folder of folders) {
      const text = read(`.kiro/skills/${folder}/SKILL.md`);
      const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
      expect(front, `${folder} frontmatter`).not.toBeNull();
      const name = /^name:\s*(.+?)\s*$/m.exec(front![1]!);
      expect(name?.[1]).toBe(folder);
      expect(front![1]).toMatch(/^description:\s*\S/m);
    }
  });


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
