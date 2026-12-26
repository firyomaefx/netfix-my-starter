# Authentication architecture

## Development-only adapter

The current development adapter:

- uses no email/SMS provider;
- verifies identities only as labelled fixtures;
- stores only SHA-256 session hashes;
- accepts only loopback customer auth routes;
- cannot enable in deployed environments.

It is not production authentication.

## Required production adapter

Before production, choose an approved provider or a professionally reviewed provider abstraction that supports:

- verified email login/magic links or passkeys;
- Malaysian phone normalization and provider verification;
- MFA/session revocation where appropriate;
- OTP resend/attempt cooldown;
- enumeration-safe responses;
- account linking confirmation;
- deletion/recovery workflows.

## Session rules

- customer session tokens are bearer secrets and are never stored in plaintext;
- expiry and revoked status are checked server-side;
- logout revokes the presented session;
- no `nfx_dev_session_` token is accepted in production configuration.

## Identity linking

Never merge accounts solely by matching an unverified email or phone. Link only after provider-verified control and explicit user confirmation.
