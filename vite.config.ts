import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: 'assets',
  build: { outDir: 'dist' },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'game',
          environment: 'jsdom',
          include: ['test/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'core',
          environment: 'node',
          // The preview latency test is timing-sensitive; parallel files add CPU contention.
          fileParallelism: false,
          include: ['test/core/**/*.test.ts'],
        },
      },
    ],
  },
} as Parameters<typeof defineConfig>[0]);
