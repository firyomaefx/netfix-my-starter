# Payments and refunds

## Current state

- Checkout is disabled.
- The disabled adapter refuses order creation.
- The sandbox adapter is an explicitly labelled local fixture only.
- No external Billplz request or real refund is executed.

## Billplz production requirements

Before any sandbox or production integration:

- obtain merchant/sandbox credentials securely;
- configure collection and callback URLs with HTTPS;
- verify X Signature/HMAC callback data according to current official Billplz documentation;
- validate provider bill ID, amount, currency and order binding;
- reconcile callbacks by provider status and idempotency key;
- handle duplicate/out-of-order callbacks;
- use sandbox fixtures without real payment credentials;
- keep production payment activation false until owner approval.

## Refunds

The seven-day window is measured from trusted server activation time. Claims opened within the window may be reviewed after it. Refund processing requires human evidence review and cannot be authorized by AI.

## Entitlements

Approved refund disbursement revokes only the associated purchase entitlement. It must not revoke unrelated valid periods or devices.
