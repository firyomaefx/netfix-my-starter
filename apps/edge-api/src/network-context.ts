import { PROVIDER_CATALOG } from './knowledge';

/**
 * Probable-provider heuristics from network-layer metadata.
 *
 * This is deliberately conservative. ASN/organization estimates come from Cloudflare edge
 * metadata, can be wrong (VPNs, corporate NAT, MVNOs, roaming) and are NEVER treated as
 * confirmed. The customer must confirm or correct the provider manually.
 */
const ASN_HINTS: Readonly<Record<number, { providerId: string; confidence: 'low' }>> = Object.freeze({
  // Heuristic hints only. Unlisted ASNs return no suggested provider.
  4788: { providerId: 'unifi', confidence: 'low' }, // TM global backbone (often Unifi customers)
  9534: { providerId: 'maxis', confidence: 'low' }, // Maxis
});

export interface NetworkContextEstimate {
  asn: number | null;
  organization: string | null;
  providerId: string | null;
  providerName: string | null;
  matchConfidence: 'low' | 'none';
}

export interface NetworkContext {
  source: 'estimated_from_edge' | 'unavailable';
  estimated: NetworkContextEstimate | null;
  country: string | null;
  colo: string | null;
  userConfirmationRequired: true;
  heuristic: true;
  noteKey: string;
  asOf: string;
}

interface CfMetadata {
  asn?: unknown;
  asOrganization?: unknown;
  country?: unknown;
  colo?: unknown;
}

function asString(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function asAsn(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value;
  if (typeof value === 'string' && /^[0-9]{1,10}$/.test(value)) return Number(value);
  return null;
}

export function readCfMetadata(request: Request): CfMetadata | undefined {
  return (request as unknown as { cf?: CfMetadata }).cf;
}

export function estimateNetworkContext(cf: CfMetadata | undefined, nowIso: string): NetworkContext {
  const asn = asAsn(cf?.asn);
  const organization = asString(cf?.asOrganization, 120);
  const country = asString(cf?.country, 2);
  const colo = asString(cf?.colo, 8);
  if (!cf || (asn === null && organization === null)) {
    return {
      source: 'unavailable',
      estimated: null,
      country: country ?? null,
      colo: colo ?? null,
      userConfirmationRequired: true,
      heuristic: true,
      noteKey: 'networkContext.unavailable',
      asOf: nowIso,
    };
  }
  const hint = asn !== null ? ASN_HINTS[asn] : undefined;
  const provider = hint ? PROVIDER_CATALOG.providers.find((p) => p.id === hint.providerId) : undefined;
  return {
    source: 'estimated_from_edge',
    estimated: {
      asn,
      organization,
      providerId: provider ? provider.id : null,
      providerName: provider ? provider.name : null,
      matchConfidence: provider ? 'low' : 'none',
    },
    country: country ?? null,
    colo: colo ?? null,
    userConfirmationRequired: true,
    heuristic: true,
    noteKey: 'networkContext.disclaimer',
    asOf: nowIso,
  };
}
