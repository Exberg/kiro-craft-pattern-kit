import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const srcDir = join(root, 'src', 'core');

function listSources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listSources(p));
    else if (/\.(ts|tsx|js|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

/** Remove comments and the contents of string/template literals so only code remains. */
function stripCommentsAndStrings(src: string): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    const n = src[i + 1];
    if (c === '/' && n === '/') {
      while (i < src.length && src[i] !== '\n') i++;
    } else if (c === '/' && n === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
    } else if (c === '"' || c === "'" || c === '`') {
      const quote = c;
      out += quote;
      i++;
      while (i < src.length && src[i] !== quote) {
        if (src[i] === '\\') i++;
        i++;
      }
      out += quote;
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

const FORBIDDEN: Array<[string, RegExp]> = [
  ['document', /\bdocument\b/],
  ['window', /\bwindow\b/],
  ['HTMLImageElement', /\bHTMLImageElement\b/],
  ['HTMLCanvasElement', /\bHTMLCanvasElement\b/],
  ['fetch', /\bfetch\s*\(/],
  ['Audio', /\bnew\s+Audio\b|\bAudio\s*\(/],
  ['Image', /\bnew\s+Image\b/],
  ['import.meta.glob', /\bimport\s*\.\s*meta\s*\.\s*glob\b/],
  ['XMLHttpRequest', /\bXMLHttpRequest\b/],
  ['localStorage', /\blocalStorage\b/],
];

describe('core boundary', () => {
  const files = listSources(srcDir);

  it('finds source files to scan', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('scanner ignores comments and strings but catches real code', () => {
    const sample = `// document window fetch(\n/* new Audio() */ const s = "window fetch(";\nconst a = 1;`;
    const code = stripCommentsAndStrings(sample);
    for (const [, re] of FORBIDDEN) expect(re.test(code)).toBe(false);
    expect(FORBIDDEN[0]![1].test(stripCommentsAndStrings('document.body'))).toBe(true);
    expect(FORBIDDEN[4]![1].test(stripCommentsAndStrings('await fetch(u)'))).toBe(true);
    expect(FORBIDDEN[7]![1].test(stripCommentsAndStrings('import.meta.glob("x")'))).toBe(true);
  });

  it('src/** has no DOM, browser, or asset-loading identifiers', () => {
    const hits: string[] = [];
    for (const file of files) {
      const code = stripCommentsAndStrings(readFileSync(file, 'utf8'));
      for (const [name, re] of FORBIDDEN) {
        if (re.test(code)) hits.push(`${relative(root, file)}: ${name}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('package.json dependencies are only clipper2-ts and pdf-lib', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    expect(Object.keys(pkg.dependencies ?? {}).sort()).toEqual(['clipper2-ts', 'pdf-lib']);
    expect(pkg.peerDependencies ?? {}).toEqual({});
  });

  it('src/core imports nothing from the game', () => {
    const hits: string[] = [];
    for (const file of files) {
      const src = readFileSync(file, 'utf8');
      for (const m of src.matchAll(/\bfrom\s+['"](\.[^'"]*)['"]/g)) {
        const target = join(file, '..', m[1]!);
        if (relative(srcDir, target).startsWith('..')) hits.push(`${relative(root, file)}: ${m[1]}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
