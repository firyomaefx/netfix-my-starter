import { describe, expect, it } from 'vitest';
import {
  CONSENT_VERSION,
  createSessionSchema,
  identifySchema,
  submitTestResultSchema,
  updateContextSchema,
} from '@netfix/shared';

const validCreate = {
  locale: 'en',
  product: 'home_wifi',
  symptom: 'slow',
  provider: { name: 'Unifi (Telekom Malaysia)', source: 'user_confirmed' },
  planMbps: 100,
  device: { model: 'DIR-X1860Z', firmwareOrOs: 'V1.0', source: 'self_reported' },
  consent: { accepted: true, version: CONSENT_VERSION },
};

describe('create session validation', () => {
  it('accepts a valid payload and applies defaults', () => {
    const result = createSessionSchema.safeParse(validCreate);
    expect(result.success).toBe(true);
    const minimal = createSessionSchema.safeParse({
      product: 'mobile',
      symptom: 'check',
      consent: { accepted: true, version: 'x' },
    });
    expect(minimal.success).toBe(true);
    if (minimal.success) expect(minimal.data.locale).toBe('en');
  });

  it('rejects unknown products and symptoms', () => {
    expect(createSessionSchema.safeParse({ ...validCreate, product: 'go_5g' }).success).toBe(false);
    expect(createSessionSchema.safeParse({ ...validCreate, symptom: 'hacked' }).success).toBe(false);
    expect(createSessionSchema.safeParse({ ...validCreate, product: undefined }).success).toBe(false);
  });

  it('requires explicit consent with accepted === true', () => {
    expect(createSessionSchema.safeParse({ ...validCreate, consent: undefined }).success).toBe(false);
    expect(createSessionSchema.safeParse({ ...validCreate, consent: { accepted: false, version: 'v1' } }).success).toBe(false);
    expect(createSessionSchema.safeParse({ ...validCreate, consent: { accepted: 'true', version: 'v1' } }).success).toBe(false);
    expect(createSessionSchema.safeParse({ ...validCreate, consent: { accepted: true, version: '' } }).success).toBe(false);
  });

  it('rejects oversized and malformed free text', () => {
    expect(
      createSessionSchema.safeParse({ ...validCreate, provider: { name: 'a'.repeat(81), source: 'user_confirmed' } }).success,
    ).toBe(false);
    expect(
      createSessionSchema.safeParse({ ...validCreate, device: { model: 'm'.repeat(101), firmwareOrOs: '', source: 'self_reported' } }).success,
    ).toBe(false);
    expect(createSessionSchema.safeParse({ ...validCreate, device: { model: 'x', firmwareOrOs: 'f'.repeat(61), source: 'self_reported' } }).success).toBe(false);
  });

  it('bounds plan speed and rejects non-numeric values', () => {
    expect(createSessionSchema.safeParse({ ...validCreate, planMbps: null }).success).toBe(true);
    expect(createSessionSchema.safeParse({ ...validCreate, planMbps: 0 }).success).toBe(false);
    expect(createSessionSchema.safeParse({ ...validCreate, planMbps: -5 }).success).toBe(false);
    expect(createSessionSchema.safeParse({ ...validCreate, planMbps: 100001 }).success).toBe(false);
    expect(createSessionSchema.safeParse({ ...validCreate, planMbps: '100' }).success).toBe(false);
    expect(createSessionSchema.safeParse({ ...validCreate, planMbps: Number.POSITIVE_INFINITY }).success).toBe(false);
  });

  it('accepts only supported identity sources', () => {
    expect(
      createSessionSchema.safeParse({ ...validCreate, device: { model: 'X', firmwareOrOs: '', source: 'automatic' } }).success,
    ).toBe(false);
    expect(
      createSessionSchema.safeParse({ ...validCreate, provider: { name: 'X', source: 'guessed' } }).success,
    ).toBe(false);
  });
});

describe('context update and identify validation', () => {
  it('requires at least one context field', () => {
    expect(updateContextSchema.safeParse({}).success).toBe(false);
    expect(updateContextSchema.safeParse({ symptom: 'lag' }).success).toBe(true);
    expect(updateContextSchema.safeParse({ planMbps: null }).success).toBe(true);
  });

  it('requires user confirmation for identification', () => {
    expect(identifySchema.safeParse({ method: 'manual', model: 'DIR-X1860Z', confirmedByUser: true }).success).toBe(true);
    expect(identifySchema.safeParse({ method: 'manual', model: 'DIR-X1860Z', confirmedByUser: false }).success).toBe(false);
    expect(identifySchema.safeParse({ method: 'magic', model: 'X', confirmedByUser: true }).success).toBe(false);
  });
});

describe('test result validation', () => {
  const validResult = {
    scope: 'local-development',
    method: 'http-loopback-v1',
    adapterVersion: 'http-probe-1.0.0',
    metrics: {
      downloadMbps: 80.5,
      uploadMbps: 40.2,
      httpRttMs: 1.2,
      httpVariationMs: 0.4,
      idleRttSampleCount: 5,
      downloadSampleCount: 1,
      uploadSampleCount: 1,
    },
    quality: { complete: true, cancelled: false, timedOut: false, flags: ['local_host_only'] },
    bytesDownloaded: 1_050_000,
    bytesUploaded: 1_048_576,
    budgetBytes: 2_162_688,
  };

  it('accepts a bounded local result', () => {
    expect(submitTestResultSchema.safeParse(validResult).success).toBe(true);
  });

  it('rejects fixture scope, negative or absurd metrics, and oversized payloads', () => {
    expect(submitTestResultSchema.safeParse({ ...validResult, scope: 'fixture' }).success).toBe(false);
    expect(submitTestResultSchema.safeParse({ ...validResult, metrics: { ...validResult.metrics, downloadMbps: -1 } }).success).toBe(false);
    expect(submitTestResultSchema.safeParse({ ...validResult, metrics: { ...validResult.metrics, httpRttMs: 60001 } }).success).toBe(false);
    expect(submitTestResultSchema.safeParse({ ...validResult, bytesDownloaded: 100 * 1024 * 1024 }).success).toBe(false);
    expect(submitTestResultSchema.safeParse({ ...validResult, budgetBytes: 0 }).success).toBe(false);
    expect(submitTestResultSchema.safeParse({ ...validResult, metrics: { ...validResult.metrics, idleRttSampleCount: 1.5 } }).success).toBe(false);
  });

  it('does not accept client-supplied provenance', () => {
    const parsed = submitTestResultSchema.safeParse({ ...validResult, provenance: 'measurement_endpoint_observed' });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect('provenance' in parsed.data).toBe(false);
  });
});
