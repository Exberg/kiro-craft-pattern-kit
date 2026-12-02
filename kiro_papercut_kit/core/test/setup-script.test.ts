import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

// Requirements 3.2, 3.3: setup.sh rejects Node.js older than 20 with an actionable message.
const repoRoot = resolve(__dirname, '../../..');
const stubDir = mkdtempSync(join(tmpdir(), 'stub-node-'));

afterAll(() => rmSync(stubDir, { recursive: true, force: true }));

describe.skipIf(process.platform === 'win32')('setup.sh', () => {
  it('exits non-zero and names Node.js, version 20, and the install link when node is v18', () => {
    const stub = join(stubDir, 'node');
    writeFileSync(stub, '#!/bin/sh\necho v18.0.0\n');
    chmodSync(stub, 0o755);

    const result = spawnSync('bash', [join(repoRoot, 'setup.sh')], {
      env: { ...process.env, PATH: `${stubDir}:/usr/bin:/bin` },
      encoding: 'utf8',
      timeout: 30_000,
    });

    const output = `${result.stdout}${result.stderr}`;
    expect(result.status).not.toBe(0);
    expect(output).toContain('Node.js');
    expect(output).toContain('20');
    expect(output).toContain('https://nodejs.org');
  });
});
