import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');

const SKILLS = ['add-cut-tool', 'fix-uncuttable-design', 'new-papercut-app', 'tune-craft-rules'];

describe('Starter_Kit structure', () => {
  it('has exactly four Kiro_Skills, each with name equal to its folder (Req 23.1, 23.6)', () => {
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

  it('mcp.json registers paper-cut-kit (Req 21.7)', () => {
    const cfg = JSON.parse(read('.kiro/settings/mcp.json')) as {
      mcpServers: Record<string, { command: string; args: string[] }>;
    };
    const server = cfg.mcpServers['paper-cut-kit'];
    expect(server).toBeDefined();
    expect(server!.command).toBe('pnpm');
    expect(server!.args).toEqual(expect.arrayContaining(['--filter', '@paper-cut-kit/mcp', 'start']));
  });

  it('Validate_Hook triggers on my_apps/** (Req 22.3)', () => {
    const hook = JSON.parse(read('.kiro/hooks/validate-on-save.kiro.hook')) as {
      when: { type: string; patterns: string[] };
    };
    expect(hook.when.type).toBe('fileEdited');
    expect(hook.when.patterns).toEqual(['my_apps/**']);
  });

  it('pnpm-workspace.yaml lists both globs (Req 1.3)', () => {
    const globs = [...read('pnpm-workspace.yaml').matchAll(/^\s*-\s*["']?([^"'\s]+)["']?\s*$/gm)].map((m) => m[1]);
    expect(globs).toEqual(expect.arrayContaining(['kiro_papercut_kit/*', 'my_apps/*']));
  });
});
