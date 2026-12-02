import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: 'assets',
  build: { outDir: 'dist' },
  test: { environment: 'jsdom' },
} as Parameters<typeof defineConfig>[0]);
