import { describe, expect, it } from 'vitest';
import { addCalendarMonthsUtc, entitlementExpiryForActivation, inclusiveTaxSnapshot, priceForProduct } from '@netfix/shared';

describe('licensing and tax snapshots', () => {
  it('adds six calendar months with last-day clamp and leap handling', () => {
    expect(entitlementExpiryForActivation('2026-01-31T12:00:00Z')).toBe('2026-07-31T12:00:00.000Z');
    expect(entitlementExpiryForActivation('2024-02-29T12:00:00Z')).toBe('2024-08-29T12:00:00.000Z');
    expect(addCalendarMonthsUtc('2026-11-30T10:00:00Z', 1)).toBe('2026-12-30T10:00:00.000Z');
  });

  it('preserves final fixed prices', () => {
    expect(priceForProduct('mobile')).toBe(990);
    expect(priceForProduct('home_wifi')).toBe(1990);
    expect(priceForProduct('mobile_broadband')).toBe(1990);
  });

  it('uses integer-sen inclusive 8 percent snapshots before registration review', () => {
    expect(inclusiveTaxSnapshot(990, 800, '2026-01-01', 'tax-8-v1')).toEqual({
      status: 'applicable', rateBps: 800, grossSen: 990, taxableBaseSen: 917, taxSen: 73, effectiveDate: '2026-01-01', termsVersion: 'tax-8-v1',
    });
    expect(inclusiveTaxSnapshot(1990, 800, null, 'tax-8-v1').taxSen).toBe(147);
  });
});
