# ADR 0002 - `cloudflare.config.ts` and the `cf` CLI replace `wrangler.jsonc`

- Status: Accepted
- Date: 2026-12-26
- Decision owner: engineering (tooling)

## Context

The starter shipped `wrangler.jsonc` with Wrangler 4. When `@cloudflare/vite-plugin` 2.2.3 was installed, it refused to start with: "Found `wrangler.jsonc` but no `cloudflare.config.ts`. The Cloudflare Vite plugin no longer reads Wrangler configuration files."

The plugin's config option no longer uses the Wrangler path, and `@cloudflare/vitest-plugin` 1.13.2 supports `config: './cloudflare.config.ts'`. The installed `cf` CLI is version 1.4.0; a global or older `cf` 0.15.0 is not compatible with these commands.

## Decision

- Use `cloudflare.config.ts` (via `defineConfig` and typed `bindings` from `cf/config`) as the single project configuration for Vite dev/build and the `cf` CLI.
- Use `cf d1 migrations apply <database-uuid> --local` for local migrations. The database UUID is `00000000-0000-4000-8000-000000000000`, a synthetic v4-style placeholder used only for loopback development. `cf` requires the UUID and rejects the all-zero v3-style UUID.
- Remove `wrangler.jsonc` and the direct `wrangler` dependency; keep locked `cf@1.4.0` as a devDependency.
- Configure Worker Test runs with `config: './cloudflare.config.ts'` in `vitest.workers.config.ts`.
- Declare `LOCAL_MEASUREMENTS` as `bindings.secret()` so no local-only flag is committed in the project config; `.dev.vars` (gitignored, created from `.dev.vars.example`) supplies it only during loopback development.
- Safe committed bindings: `CHECKOUT_ENABLED="false"`, `MEASUREMENT_MODE="disabled"`. These are defence in depth; the Worker also hard-codes the gates.

## Consequences

- One config file is read by dev server, build, local migration tool and Worker tests; the old `wrangler.jsonc` was deleted to prevent drift.
- Tooling must invoke the workspace-local `cf` (npm scripts already do) rather than an older global binary.
- Local D1 state lives in `.cloudflare/state`, not `.wrangler/state`. `scripts/reset-local-db.mjs` removes both local-only locations.
- Remote deployment with `cf` was not attempted or verified. A future deployment runbook must confirm the pinned CLI's remote deploy and migration behaviour against official docs before use.
- `dev.vars` support was verified by observing `/api/v1/health` switch `localDevelopmentEnabled` to `true` only when the `.dev.vars` value was declared as a secret binding and the request host was loopback.
