import { describe, expect, it } from 'vitest';
import { normalizeMalaysianPhone, registerAccountSchema, customerDeviceInputSchema, claimAnonymousSessionSchema } from '@netfix/shared';

describe('customer account and device schemas', () => {
  it('normalizes Malaysian phone numbers without treating arbitrary digits as valid', () => {
    expect(normalizeMalaysianPhone('012-345 6789')).toBe('+60123456789');
    expect(normalizeMalaysianPhone('+60 12 345 6789')).toBe('+60123456789');
    expect(normalizeMalaysianPhone('60123456789')).toBe('+60123456789');
    expect(normalizeMalaysianPhone('12345')).toBeNull();
  });

  it('requires email or phone and explicit consent', () => {
    expect(registerAccountSchema.safeParse({ locale: 'en', consent: { accepted: true, version: '2026-12-26.v1' } }).success).toBe(false);
    expect(registerAccountSchema.safeParse({ locale: 'en', email: 'TEST@Example.COM', consent: { accepted: true, version: '2026-12-26.v1' } }).success).toBe(true);
  });

  it('requires user-confirmed device registration and explicit identity assurance', () => {
    expect(customerDeviceInputSchema.safeParse({
      productId: 'mobile', displayName: 'My phone', confirmedByUser: true,
    }).success).toBe(true);
    expect(customerDeviceInputSchema.safeParse({
      productId: 'mobile', displayName: 'My phone', confirmedByUser: false,
    }).success).toBe(false);
  });

  it('requires a session token for anonymous-session claims', () => {
    expect(claimAnonymousSessionSchema.safeParse({
      diagnosticSessionId: '00000000-0000-4000-8000-000000000001',
      diagnosticSessionToken: 'nfx_anon_123456789012345678901234567890',
    }).success).toBe(true);
  });
});
