# Measurement cost model and staged implementation

Status: planning only; no external measurement endpoint is enabled or provisioned. Published Cloudflare and Billplz costs are sourced where noted. Actual Malaysian vendor quotations, traffic mix and FX are not available.

## 1. Scenario assumptions

Every diagnostic session is assumed to be **one free quick health profile** in the first cost model: 2-5 MB transfer envelope, target 3 MB. For cost sensitivity, use the 3 MB target plus one retry and 16 API/subresource operations. This is a planning bound, not a measured result.

Prices use USD 4.50/RM for planning. Cloudflare Workers Paid is $5/month; HTTP requests are $0.30 per million after 10 million/month. CPU is $0.02 per million 1-ms-equivalent CPU ms after 30 million ms. D1 Paid includes 25 billion reads and 50 million writes/month; storage 5 GB then $0.75/GB-month. No tested network-egress charge is known for the self-owned Worker traffic in this code; do not assume Cloudflare response egress is free at scale without written quotation/account terms.

## 2. Session estimates

| Diagnostic sessions | Average transfer/session | Estimated transfer | D1 + Worker planning cost | Operational estimate |
|---|---:|---:|---:|---:|
| 100 | 3 MB | 0.3 GB | RM 22.50–RM 25.00 | Mostly $5 Workers subscription; D1 included in tier |
| 1,000 | 3 MB | 3 GB | RM 22.50–RM 25.00 | Nearly fixed cost; below free tiers/overages |
| 10,000 | 3 MB | 30 GB | RM 22.50–RM 35.00 | Worker/D1 requests may be dominant; no measured CPU |
| 100,000 | 3 MB | 300 GB | RM 30.00–RM 65.00 | Paid plan and request billing likely; load test required |

These values exclude:

- retry traffic and abandoned sessions;
- R2, DNS/domain, backup, logging, monitoring, Turnstile and email;
- a separately hosted LibreSpeed endpoint or commercial API;
- payment fees, support, AI, legal, tax or founder time;
- actual bandwidth/egress agreement;
- operator support at the 100,000-session level.

At 100 MB per full profile, transfer equals 10 GB, 100 GB, 1 TB and 10 TB for 100/1k/10k/100k sessions. Full 5G advanced tests can be 100-300 MB only with explicit consent.

## 3. Commercial comparisons

| Solution | Malaysian reach | Packet-loss option | Published fixed cost | Per-volume economics | Commercial permission | Recommendation |
|---|---|---|---|---|---|---|
| Own Cloudflare Worker + D1 | Kuala Lumpur and Kuching listed by Cloudflare network data | Separate TURN design only | Workers Paid from USD5/month; D1 Paid 25B reads/50M writes included | No explicit response-egress charge verified; request/CPU/D1 billed | Customer terms; no third-party endpoint | **Best first economics** |
| Cloudflare @cloudflare/speedtest SDK + own Workers | Same as own Cloudflare | WebRTC TURN, TURN $0.05/real-time GB outbound when standalone | SDK MIT; own Workers/D1 costs | SDK only; hosted TURN traffic separate | Own endpoints; SDK licence separate from hosted service | Consider after own meter validation |
| Hosted speed.cloudflare.com | Cloudflare network | SDK/TURN support | Hosted use not quoted for commercial embedding | Unknown and not confirmed | **Not granted** | Reject |
| LibreSpeed on Malaysian VPS | Depends on VPS and route | Backend-specific; optional IP/ICMP or external protocol | Unknown; VPS bandwidth quote required | VPS/month + bandwidth + maintenance | LGPLv3 code; self-host terms | Possible independent reference, not first |
| M-Lab | No guaranteed Malaysia server | NDT-style metrics vary | Contribution/sponsorship required for commercial integration | Unknown sponsorship/engineering | Commercial application contribution required | Reject until agreement |
| Ookla commercial | Commercial network via agreement | Commercial suite, API unspecified | Contact sales | Unknown | Required written agreement | Not economical until quoted |

## 4. Economical recommendation

**Recommend own Cloudflare Worker endpoints first**, using the ticket-governed `http-meter-v2` already implemented. It has the lowest integration and data-controller risk and uses the app's D1 account rather than a third-party measurement API.

Do not claim exact peak throughput or packet loss. The browser meter remains `browser_reported` for timing. The endpoint ledger is server-observed only for reserved/served bytes. Before any commercial claim, validate home Wi-Fi, mobile data and 4G/5G broadband in controlled, consented tests against an independent authorized reference.

Cloudflare's SDK may be adopted later for a more mature engine only if it runs against our own authorized targets. It must not silently use `speed.cloudflare.com` unless written commercial permission exists.

## 5. Staging configuration prepared

No staging resource is created. The Worker recognizes these variables:

- `MEASUREMENT_INTERNET_ENABLED=true`
- `MEASUREMENT_PROVIDER_ID=<provider-id>`
- `MEASUREMENT_ENDPOINT_ORIGIN=https://<exact-staging-origin>`
- `LOCAL_MEASUREMENTS=true` only on loopback development
- `MEASUREMENT_MODE=authorized` is informational and cannot enable measurement

The exact origin must be HTTPS, bare, with no path, query or credentials. The runtime must receive the same origin in the request URL.

Before enablement:

1. Owner approves Cloudflare account, staging domain/environment and cost ceiling.
2. A real D1 database and migration `0002` are created by an approved deployment process.
3. Migration `0003` is applied to local/staging D1.
4. A staging-only provider ID and exact HTTPS origin are configured.
5. Health reports `authorized-internet` only when all gates match.
6. Owner performs controlled home Wi-Fi, LTE/5G, Wi-Fi/LAN isolation and data-budget tests.
7. External measurement stays disabled until owner signs off.

## 6. Terraform/deployment status

Prepared only: Terraform skeleton validates locally, with D1/R2 opt-in defaults false. No apply, state backend or cloud account is configured.

Real deployment still requires:

- owner-approved Cloudflare account/credentials;
- remote encrypted state backend and locking;
- real D1 database UUID/binding;
- staging DNS/Workers hostname;
- spending limit and alerting;
- migration run against staging D1;
- exact staging origin in secrets/bindings;
- no `terraform apply` or public deployment without owner approval.
