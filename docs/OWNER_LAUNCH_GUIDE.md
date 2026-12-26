# Owner launch guide

## Status

NetFix MY is locally functional and staging-ready. It is not deployed, commercially ready or physically verified.

## 1. Decide the Cloudflare owner account

- Create or choose the owner-controlled Cloudflare account.
- Create separate development, staging and production resources.
- Use least-privilege tokens stored in secure local configuration.
- Do not send a token through chat.

Success: the owner can view the account and Terraform/Cloudflare state without exposing secrets.

## 2. Approve infrastructure budget

Budget ceiling should include:

- Workers/D1 usage.
- R2 only if justified.
- Real measurement bandwidth.
- Workers AI if enabled.
- Turnstile.
- Domain/DNS.
- Authentication/email/SMS providers.
- Billplz merchant and payment fees.

## 3. Approve the measurement provider

- Choose own Cloudflare edge endpoints or a separately authorized fallback.
- Record terms, endpoint region, data handling and cost.
- Configure exact bare HTTPS origin.
- Keep local loopback measurements separate.

Success: a real staging test reports an authorized-internet provenance and server-observed bytes.

## 4. Create the staging environment

Use `docs/STAGING_DEPLOYMENT_RUNBOOK.md`. Keep checkout, AI, real measurement and Turnstile disabled until separately approved.

## 5. Test physical devices

Use `docs/PHYSICAL_DEVICE_TESTING_GUIDE.md`.

Test:

- Owner-approved home router and internet provider.
- iPhone and Android on LTE/5G.
- 4G/5G broadband router where available.
- Before/after comparable measurements.
- Recovery and rollback.

Success: evidence is reviewed and a fix is separately lab/pilot verified.

## 6. Configure authentication

Choose an economical supported email/phone provider. The local development adapter is for fixtures only and must not run in production.

## 7. Configure Billplz sandbox

- Create sandbox account and collection.
- Store sandbox credentials securely.
- Configure X Signature callback verification.
- Test pending, paid, failed, duplicate and out-of-order callbacks.
- Keep real checkout disabled.

## 8. Legal and tax review

Do not publish final terms or tax conclusions without Malaysian legal/tax review. Provide no invented business registration or tax details.

## 9. Controlled beta

- Invite only approved participants.
- Use staging data and synthetic payments.
- Record support, outcome, refund and cost evidence.
- Do not call this physical beta complete until real devices participate.

## 10. Production approval

The owner may approve production only after the launch gates in `docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md` are satisfied. No single milestone or test count overrides those gates.
