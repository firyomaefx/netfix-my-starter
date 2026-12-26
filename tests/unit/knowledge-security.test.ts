import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  devicesFileSchema,
  fixesFileSchema,
  isPaidEligibleFixStatus,
  providersFileSchema,
  type FixEntry,
} from '@netfix/shared';
import {
  clientKey,
  extractBearerToken,
  generateSessionToken,
  sha256Hex,
  timingSafeEqualStrings,
} from '../../apps/edge-api/src/security';
import { estimateNetworkContext } from '../../apps/edge-api/src/network-context';

const root = path.resolve(import.meta.dirname, '..', '..');
const readJson = (name: string): unknown => JSON.parse(readFileSync(path.join(root, 'knowledge', name), 'utf8')) as unknown;

describe('knowledge base', () => {
  it('parses all committed knowledge files against the versioned schemas', () => {
    const providers = providersFileSchema.safeParse(readJson('providers.json'));
    const devices = devicesFileSchema.safeParse(readJson('devices.json'));
    const fixes = fixesFileSchema.safeParse(readJson('fixes.json'));
    expect(providers.success).toBe(true);
    expect(devices.success).toBe(true);
    expect(fixes.success).toBe(true);
    if (providers.success) {
      expect(providers.data.providers.length).toBeGreaterThanOrEqual(8);
      for (const p of providers.data.providers) {
        expect(p.reviewStatus).toBe('unverified');
        expect(new URL(p.officialUrl).protocol).toBe('https:');
      }
    }
    if (devices.success) {
      expect(devices.data.devices.length).toBeGreaterThanOrEqual(8);
      for (const d of devices.data.devices) expect(d.reviewStatus).toBe('unverified');
    }
    if (fixes.success) expect(fixes.data.fixes).toEqual([]);
  });

  it('rejects duplicate ids and invalid review statuses', () => {
    const providers = (readJson('providers.json') as { providers: unknown[] }).providers;
    expect(providersFileSchema.safeParse({ version: 1, providers: [providers[0], providers[0]] }).success).toBe(false);
    expect(
      providersFileSchema.safeParse({ version: 1, providers: [{ ...(providers[0] as object), reviewStatus: 'trusted' }] }).success,
    ).toBe(false);
    expect(providersFileSchema.safeParse({ version: 2, providers }).success).toBe(false);
  });

  it('only treats verified, reviewed, current, evidence-backed fixes as paid-eligible', () => {
    const base: FixEntry = {
      id: 'sample_fix',
      version: '1.0.0',
      status: 'lab_verified',
      titleKey: 'fix.sample.title',
      productIds: ['home_wifi'],
      symptomKeys: ['slow'],
      ruleIds: ['WIFI-001'],
      deviceSelectors: { deviceIds: ['dlink_dir_x1860z'] },
      prerequisites: [],
      excludedConditions: [],
      riskLevel: 'low',
      saveBeforeKeys: [],
      steps: [{ order: 1, instructionKey: 'fix.sample.step1' }],
      successCriteria: {
        metric: 'download_mbps',
        direction: 'increase',
        minRelativeChangePct: 20,
        minAbsoluteChange: null,
        minComparableTrials: 3,
        notes: 'Lab comparison only.',
      },
      recovery: 'Restore the saved previous setting.',
      sources: [{ title: 'Official manual', url: 'https://example.org/manual', retrievedAt: '2026-12-26' }],
      reviewer: 'Lab reviewer',
      reviewedAt: '2026-12-20T00:00:00.000Z',
      reviewExpiresAt: '2027-12-20T00:00:00.000Z',
      testEvidenceNote: 'Controlled three-trial lab result.',
    };
    const now = '2026-12-26T00:00:00.000Z';
    expect(isPaidEligibleFixStatus(base, now)).toBe(true);
    expect(isPaidEligibleFixStatus({ ...base, status: 'documented' }, now)).toBe(false);
    expect(isPaidEligibleFixStatus({ ...base, status: 'unverified' }, now)).toBe(false);
    expect(isPaidEligibleFixStatus({ ...base, status: 'disabled' }, now)).toBe(false);
    expect(isPaidEligibleFixStatus({ ...base, reviewer: null }, now)).toBe(false);
    expect(isPaidEligibleFixStatus({ ...base, reviewedAt: null }, now)).toBe(false);
    expect(isPaidEligibleFixStatus({ ...base, testEvidenceNote: '  ' }, now)).toBe(false);
    expect(isPaidEligibleFixStatus({ ...base, reviewExpiresAt: null }, now)).toBe(false);
    expect(isPaidEligibleFixStatus({ ...base, reviewExpiresAt: '2026-12-25T23:59:59.000Z' }, now)).toBe(false);
    expect(isPaidEligibleFixStatus({ ...base, reviewExpiresAt: now }, now)).toBe(false);
    expect(isPaidEligibleFixStatus(base, 'not-a-date')).toBe(false);
    expect(fixesFileSchema.safeParse({ version: 1, fixes: [base, base] }).success).toBe(false);
    expect(fixesFileSchema.safeParse({ version: 1, fixes: [{ ...base, ruleIds: [] }] }).success).toBe(false);
  });
});

describe('anonymous session credential helpers', () => {
  it('generates 256-bit random opaque tokens with a recognisable prefix', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => generateSessionToken()));
    expect(tokens.size).toBe(50);
    for (const token of tokens) {
      expect(token).toMatch(/^nfx_anon_[A-Za-z0-9_-]{43}$/);
    }
  });

  it('hashes tokens with SHA-256 (known vector) and compares consistently', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(timingSafeEqualStrings('abc', 'abc')).toBe(true);
    expect(timingSafeEqualStrings('abc', 'abd')).toBe(false);
    expect(timingSafeEqualStrings('abc', 'abcd')).toBe(false);
    expect(timingSafeEqualStrings('', '')).toBe(true);
  });

  it('parses only well-formed anonymous bearer tokens', () => {
    const token = generateSessionToken();
    expect(extractBearerToken(`Bearer ${token}`)).toBe(token);
    expect(extractBearerToken(`bearer ${token}`)).toBe(token);
    expect(extractBearerToken(undefined)).toBeNull();
    expect(extractBearerToken(token)).toBeNull();
    expect(extractBearerToken('Bearer short')).toBeNull();
    expect(extractBearerToken('Basic abc')).toBeNull();
    expect(extractBearerToken(`Bearer nfx_anon_${'a'.repeat(300)}`)).toBeNull();
  });

  it('derives a coarse client key for rate limiting only', () => {
    const make = (headers: Record<string, string>) => new Request('http://127.0.0.1/api', { headers });
    expect(clientKey(make({ 'cf-connecting-ip': '203.0.113.9' }))).toBe('203.0.113.9');
    expect(clientKey(make({ 'x-forwarded-for': '198.51.100.7, 10.0.0.1' }))).toBe('198.51.100.7');
    expect(clientKey(make({}))).toBe('local');
    expect(clientKey(make({ 'cf-connecting-ip': 'x'.repeat(100) }))).toBe('local');
  });
});

describe('probable provider estimate', () => {
  const now = '2026-12-26T00:00:00.000Z';

  it('returns a low-confidence heuristic hint that always requires confirmation', () => {
    const ctx = estimateNetworkContext({ asn: 4788, asOrganization: 'Telekom Malaysia', country: 'MY', colo: 'KUL' }, now);
    expect(ctx.source).toBe('estimated_from_edge');
    expect(ctx.estimated).toMatchObject({ asn: 4788, organization: 'Telekom Malaysia', providerId: 'unifi', matchConfidence: 'low' });
    expect(ctx.userConfirmationRequired).toBe(true);
    expect(ctx.heuristic).toBe(true);
    expect(ctx.noteKey).toBe('networkContext.disclaimer');
    expect(ctx.colo).toBe('KUL');
  });

  it('does not guess a provider for unknown ASNs', () => {
    const ctx = estimateNetworkContext({ asn: 64512, asOrganization: 'Some Corporate Network', country: 'MY' }, now);
    expect(ctx.source).toBe('estimated_from_edge');
    expect(ctx.estimated).toMatchObject({ asn: 64512, providerId: null, providerName: null, matchConfidence: 'none' });
  });

  it('reports unavailable when no edge metadata exists (local development)', () => {
    const ctx = estimateNetworkContext(undefined, now);
    expect(ctx.source).toBe('unavailable');
    expect(ctx.estimated).toBeNull();
    expect(ctx.userConfirmationRequired).toBe(true);
    expect(ctx.noteKey).toBe('networkContext.unavailable');
  });

  it('handles malformed metadata defensively', () => {
    const ctx = estimateNetworkContext({ asn: 'not-a-number', asOrganization: 42, country: 'MALAYSIA', colo: { x: 1 } }, now);
    expect(ctx.source).toBe('unavailable');
    expect(ctx.country).toBe('MA');
    expect(ctx.colo).toBeNull();
  });
});
