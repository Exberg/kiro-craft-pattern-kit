import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // The preview latency test (Req 14) is timing-sensitive; parallel files add CPU contention.
    fileParallelism: false,
    include: ['test/**/*.test.ts'],
  },
});
