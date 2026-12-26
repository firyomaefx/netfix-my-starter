import { defineConfig } from 'vitest/config';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';

/**
 * Worker integration tests run the real Hono Worker inside workerd with a real local D1,
 * applying the repository migrations. No Cloudflare account or remote resource is used.
 */
export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations');
  return {
    plugins: [
      cloudflareTest({
        // cf config (replaces wrangler.jsonc), matching cloudflare.config.ts used by Vite and cf CLI.
        config: './cloudflare.config.ts',
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            CHECKOUT_ENABLED: 'false',
            MEASUREMENT_MODE: 'disabled',
            MEASUREMENT_INTERNET_ENABLED: 'false',
            MEASUREMENT_PROVIDER_ID: '',
            MEASUREMENT_ENDPOINT_ORIGIN: '',
            AI_ASSISTANCE_ENABLED: 'false',
            TURNSTILE_ENABLED: 'false',
            TURNSTILE_SECRET: '',
            LOCAL_MEASUREMENTS: '',
          },
        },
      }),
    ],
    test: {
      include: ['tests/workers/**/*.test.ts'],
      setupFiles: ['./tests/workers/setup.ts'],
      testTimeout: 30_000,
      reporters: ['default'],
    },
  };
});
