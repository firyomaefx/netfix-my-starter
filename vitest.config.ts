import { defineConfig } from 'vitest/config';

/** Pure unit tests (no Workers runtime). Worker/API integration tests use vitest.workers.config.ts. */
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    reporters: ['default'],
  },
});
