import { bindings, defineConfig } from 'cf/config';

/**
 * Cloudflare project configuration (cf / @cloudflare/vite-plugin 2.2).
 *
 * This replaces the older wrangler.jsonc used by the starter. Values here are safe
 * defaults for local development only: no production account, no paid resources and
 * no live checkout. Secrets are never stored in this file.
 */
export default defineConfig({
  worker: {
    name: 'netfix-my',
    compatibilityDate: '2026-12-26',
    entrypoint: 'apps/edge-api/src/index.ts',
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    env: {
      // Defence in depth: the Worker also hard-codes checkout as disabled.
      CHECKOUT_ENABLED: bindings.text('false'),
      MEASUREMENT_MODE: bindings.text('disabled'),
      // Local-only switch. Declared as a secret so no value is stored in this file;
      // `.dev.vars` supplies `LOCAL_MEASUREMENTS=true` during loopback development.
      // The Worker also requires a loopback request before enabling local probes.
      LOCAL_MEASUREMENTS: bindings.secret(),
      MEASUREMENT_INTERNET_ENABLED: bindings.secret(),
      MEASUREMENT_PROVIDER_ID: bindings.secret(),
      MEASUREMENT_ENDPOINT_ORIGIN: bindings.secret(),
      AI_ASSISTANCE_ENABLED: bindings.secret(),
      TURNSTILE_ENABLED: bindings.secret(),
      TURNSTILE_SECRET: bindings.secret(),
      // Synthetic local-only placeholder (not a real Cloudflare database). Replace only
      // in an owner-approved deployment environment; never commit real credentials.
      DB: bindings.d1({
        name: 'netfix-my-local',
        id: '00000000-0000-4000-8000-000000000000',
      }),
    },
  },
});
