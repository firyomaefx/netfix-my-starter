# Database design and migrations

## Migration policy

- Existing migrations are append-only and never rewritten.
- `0001_initial.sql` owns anonymous sessions and legacy results.
- `0002_measurement_tickets.sql` owns ticket-governed meter evidence.
- `0003_measurement_hardening.sql` owns session reservation concurrency.
- `0004_measurement_usage_control.sql` owns transfer/request usage ledgers.
- `0005_auth_devices_validation.sql` owns customers, identities, customer sessions, devices and physical validation.
- `0006_licensing_payments.sql` owns entitlements, sandbox payment orders/events and refunds.
- `0007_optimization_refunds_admin.sql` owns optimization sessions/events and refund evidence.

## Integrity rules

- IDs are UUIDs or opaque IDs. Raw customer identity values are not used as primary keys.
- Money is integer sen.
- Customer session tokens are stored only as SHA-256 hashes.
- Ticket tokens are stored only as SHA-256 hashes.
- Licence calculation uses UTC timestamps with `Asia/Kuching` as display policy.
- Refund entitlements must be recalculated from authoritative purchase periods.
- No migration grants production payment or external provider activation.

## Local reset

```sh
npm run db:reset:local -- --yes
npm run db:migrate:local
```

Reset is local-only and irreversible for local `.cloudflare/state`. It must not run against remote staging or production.
