import { defineConfig } from 'vite';
import { localLeaderboard } from './server/local-leaderboard';

export default defineConfig({
  base: './',
  publicDir: 'assets',
  plugins: process.env.PAPER_GHOST_LOCAL_LEADERBOARD === '1' ? [localLeaderboard()] : [],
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
