# Backup and recovery

## Current state

No remote D1, R2 or production environment exists. Local backups are only local development state and must not be treated as customer backups.

## Required staging/production procedures

- Configure remote D1 backup/export through the approved Cloudflare account.
- Record the RPO/RTO and retention periods after owner/legal review.
- Restrict backup access to owner/operations roles.
- Encrypt backup credentials and use least-privilege tokens.
- Test exports and restores on staging before production data is stored.
- Preserve payment, entitlement and audit evidence required for disputes.

## Migration safety

- Use forward migrations only.
- Never edit applied migrations.
- Apply migrations in staging first.
- Export a backup before an owner-approved production migration.
- Verify the application can read old rows while a forward migration adds columns or tables.

## Recovery drill

1. Create synthetic staging data.
2. Export D1.
3. Reset only the staging database.
4. Restore the export.
5. Re-run migrations.
6. Verify anonymous sessions, entitlements, reports and audit counts.
7. Record command results and remaining gaps.
