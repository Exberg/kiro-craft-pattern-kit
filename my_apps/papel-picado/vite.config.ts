import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  publicDir: 'assets',
  resolve: {
    alias: { '@paper-cut-kit/core': fileURLToPath(new URL('../../src/core/index.ts', import.meta.url)) },
  },
  server: { fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] } },
  build: { outDir: 'dist' },
  test: { environment: 'jsdom' },
});
