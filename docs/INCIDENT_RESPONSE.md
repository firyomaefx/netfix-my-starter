# Incident response

## Severity levels

- S1: credential/secret exposure, live payment misactivation, unauthorized device access or privacy data breach.
- S2: measurement abuse, entitlement error, refund duplicate, unplanned paid activation or unsafe fix publication.
- S3: unavailable guidance, incorrect non-sensitive catalog information or isolated UI failure.

## Immediate controls

1. Set `CHECKOUT_ENABLED=false`.
2. Set `MEASUREMENT_INTERNET_ENABLED=false`.
3. Set `AI_ASSISTANCE_ENABLED=false`.
4. Set `TURNSTILE_ENABLED=false` if Turnstile itself is implicated.
5. Revoke affected secret bindings and customer sessions.
6. Suspend affected fix IDs in the knowledge workflow.
7. Preserve request IDs, timestamps and audit events; do not collect unnecessary customer data.

## Investigation

- Use request IDs and server audit events.
- Reconcile payment and entitlement tables before restoration.
- Do not delete evidence required for a refund or security review.
- Confirm whether the incident affects only a local fixture or real production data.

## Recovery

- Restore the last known-good application commit.
- Restore D1 from the approved backup/restore procedure.
- Re-run migration checks before re-enabling a feature.
- Reconcile any affected payment/refund/entitlement records server-side.
- Re-enable measurement/AI/checkout only by separate owner approvals.

## Notification

Legal/privacy review determines whether customer or regulator notification is required. Do not promise legal notice deadlines until reviewed.
