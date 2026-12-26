import {
  devicesFileSchema,
  fixesFileSchema,
  isPaidEligibleFixStatus,
  providersFileSchema,
} from '@netfix/shared';
import providersRaw from '../../../knowledge/providers.json';
import devicesRaw from '../../../knowledge/devices.json';
import fixesRaw from '../../../knowledge/fixes.json';

/**
 * Validated, bundled knowledge catalogs. Seeds are research candidates only (`unverified`).
 * Knowledge is data, never executable instructions from the network.
 */
export const PROVIDER_CATALOG = providersFileSchema.parse(providersRaw);
export const DEVICE_CATALOG = devicesFileSchema.parse(devicesRaw);
export const FIX_CATALOG = fixesFileSchema.parse(fixesRaw);

export interface PublicCatalogEntry {
  id: string;
  name: string;
  reviewStatus: string;
  verified: boolean;
  [key: string]: unknown;
}

export function publicProviders() {
  return PROVIDER_CATALOG.providers.map((p) => ({
    id: p.id,
    name: p.name,
    kind: p.kind,
    officialUrl: p.officialUrl,
    reviewStatus: p.reviewStatus,
    verified: p.reviewStatus === 'lab_verified' || p.reviewStatus === 'pilot_verified',
    notes: p.notes,
  }));
}

export function publicDevices() {
  return DEVICE_CATALOG.devices.map((d) => ({
    id: d.id,
    productClass: d.productClass,
    brand: d.brand,
    model: d.model,
    connectionCategories: d.connectionCategories,
    reviewStatus: d.reviewStatus,
    verified: d.reviewStatus === 'lab_verified' || d.reviewStatus === 'pilot_verified',
    notes: d.notes,
  }));
}

/**
 * Convert catalog fixes into the narrow, fail-closed scope the rule engine accepts.
 * Only current, verified, reviewed, evidence-backed entries can pass. Phase 1 has none.
 */
export function approvedFixScopes(nowIso: string) {
  const nowMs = Date.parse(nowIso);
  return FIX_CATALOG.fixes
    .filter(
      (fix) =>
        (fix.status === 'lab_verified' || fix.status === 'pilot_verified') &&
        isPaidEligibleFixStatus(fix, nowIso) &&
        (fix.reviewExpiresAt !== null ? Date.parse(fix.reviewExpiresAt) > nowMs : false),
    )
    .map((fix) => ({
      id: fix.id,
      version: fix.version,
      status: fix.status as 'lab_verified' | 'pilot_verified',
      productIds: [...fix.productIds],
      productClasses: fix.deviceSelectors.productClasses ? [...fix.deviceSelectors.productClasses] : undefined,
      deviceIds: fix.deviceSelectors.deviceIds ? [...fix.deviceSelectors.deviceIds] : undefined,
      brands: fix.deviceSelectors.brands ? [...fix.deviceSelectors.brands] : undefined,
      symptomKeys: [...fix.symptomKeys],
      ruleIds: [...fix.ruleIds],
      enabled: true,
      reviewExpiresAt: fix.reviewExpiresAt,
    }));
}
