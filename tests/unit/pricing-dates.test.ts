import { describe, expect, it } from 'vitest';
import {
  ACTIVE_TAX_CONFIG,
  PLANNING_SST_ASSUMPTION,
  PRODUCTS,
  addMalaysiaMonths,
  computeInclusiveTax,
  daysRemaining,
  formatMalaysiaDateTime,
  isActiveAt,
  isProductId,
  malaysiaDateKey,
  money,
  productList,
} from '@netfix/shared';

describe('pricing in integer sen', () => {
  it('keeps the exact tax-inclusive prices: mobile RM9.90, both router products RM19.90', () => {
    expect(PRODUCTS.mobile.priceSen).toBe(990);
    expect(PRODUCTS.home_wifi.priceSen).toBe(1990);
    expect(PRODUCTS.mobile_broadband.priceSen).toBe(1990);
    for (const product of productList()) {
      expect(product.taxInclusive).toBe(true);
      expect(product.renewal).toBe('manual');
      expect(product.validityMonths).toBe(6);
      expect(Number.isInteger(product.priceSen)).toBe(true);
    }
  });

  it('formats money without floating point', () => {
    expect(money(990)).toBe('RM9.90');
    expect(money(1990)).toBe('RM19.90');
    expect(money(0)).toBe('RM0.00');
    expect(money(5)).toBe('RM0.05');
    expect(money(123456)).toBe('RM1234.56');
    expect(() => money(-1)).toThrow();
    expect(() => money(9.9)).toThrow();
    expect(() => money(Number.NaN)).toThrow();
  });

  it('rejects unknown product ids', () => {
    expect(isProductId('mobile')).toBe(true);
    expect(isProductId('home_wifi')).toBe(true);
    expect(isProductId('mobile_broadband')).toBe(true);
    expect(isProductId('go_5g')).toBe(false);
    expect(isProductId('')).toBe(false);
    expect(isProductId(null)).toBe(false);
  });
});

describe('tax placeholders', () => {
  it('ships an unregistered, zero-rate active configuration', () => {
    expect(ACTIVE_TAX_CONFIG.registered).toBe(false);
    expect(ACTIVE_TAX_CONFIG.rateBps).toBe(0);
    expect(ACTIVE_TAX_CONFIG.effectiveDate).toBeNull();
    expect(PLANNING_SST_ASSUMPTION.rateBps).toBe(800);
    expect(PLANNING_SST_ASSUMPTION.illustrativeOnly).toBe(true);
  });

  it('computes inclusive tax splits in integer sen at 8%', () => {
    expect(computeInclusiveTax(990, 800)).toEqual({ grossSen: 990, baseSen: 917, taxSen: 73, rateBps: 800 });
    expect(computeInclusiveTax(1990, 800)).toEqual({ grossSen: 1990, baseSen: 1843, taxSen: 147, rateBps: 800 });
    expect(computeInclusiveTax(990, 0)).toEqual({ grossSen: 990, baseSen: 990, taxSen: 0, rateBps: 0 });
  });

  it('rejects invalid tax inputs', () => {
    expect(() => computeInclusiveTax(-1, 800)).toThrow();
    expect(() => computeInclusiveTax(9.9, 800)).toThrow();
    expect(() => computeInclusiveTax(990, -1)).toThrow();
    expect(() => computeInclusiveTax(990, 10001)).toThrow();
    expect(() => computeInclusiveTax(990, 8.5)).toThrow();
  });
});

describe('Malaysia calendar-month validity', () => {
  it('adds six calendar months (case from starter)', () => {
    // 2025-08-31 12:00 MYT -> 2026-02-28 12:00 MYT (non-leap clamp)
    expect(addMalaysiaMonths('2025-08-31T04:00:00.000Z', 6)).toBe('2026-02-28T04:00:00.000Z');
    // 2025-08-31 02:00 MYT -> 2026-02-28 02:00 MYT
    expect(addMalaysiaMonths('2025-08-30T18:00:00.000Z', 6)).toBe('2026-02-27T18:00:00.000Z');
  });

  it('clamps leap-year month ends correctly', () => {
    expect(addMalaysiaMonths('2023-08-31T04:00:00.000Z', 6)).toBe('2024-02-29T04:00:00.000Z');
    expect(addMalaysiaMonths('2027-08-31T04:00:00.000Z', 6)).toBe('2028-02-29T04:00:00.000Z');
    expect(addMalaysiaMonths('2024-02-29T04:00:00.000Z', 12)).toBe('2025-02-28T04:00:00.000Z');
  });

  it('clamps 31-day months into 30-day months and preserves time of day', () => {
    expect(addMalaysiaMonths('2026-01-31T04:15:30.000Z', 1)).toBe('2026-02-28T04:15:30.000Z');
    expect(addMalaysiaMonths('2025-10-31T04:00:00.000Z', 6)).toBe('2026-04-30T04:00:00.000Z');
    expect(addMalaysiaMonths('2025-12-31T23:59:59.000Z', 6)).toBe('2026-06-30T23:59:59.000Z');
  });

  it('uses Malaysian civil time (UTC+8), not UTC, for the month boundary', () => {
    // 2025-08-31T20:00Z is already 2025-09-01 04:00 in Malaysia -> 2026-03-01 04:00 MYT.
    expect(addMalaysiaMonths('2025-08-31T20:00:00.000Z', 6)).toBe('2026-02-28T20:00:00.000Z');
    expect(malaysiaDateKey('2025-08-31T20:00:00.000Z')).toBe('2025-09-01');
    expect(malaysiaDateKey('2025-08-31T15:59:59.000Z')).toBe('2025-08-31');
    expect(malaysiaDateKey('2025-08-31T16:00:00.000Z')).toBe('2025-09-01');
  });

  it('never drifts into March from a February start on later renewals', () => {
    const first = addMalaysiaMonths('2026-02-28T04:00:00.000Z', 6);
    expect(first).toBe('2026-08-28T04:00:00.000Z');
    expect(addMalaysiaMonths(first, 6)).toBe('2027-02-28T04:00:00.000Z');
  });

  it('rejects invalid inputs', () => {
    expect(() => addMalaysiaMonths('not-a-date', 6)).toThrow();
    expect(() => addMalaysiaMonths('2025-08-31T04:00:00.000Z', -1)).toThrow();
    expect(() => addMalaysiaMonths('2025-08-31T04:00:00.000Z', 1.5)).toThrow();
    expect(() => addMalaysiaMonths('2025-08-31T04:00:00.000Z', 121)).toThrow();
  });

  it('treats validity as a half-open [start, expiry) interval', () => {
    const start = '2026-08-31T04:00:00.000Z';
    const expiry = addMalaysiaMonths(start, 6);
    expect(expiry).toBe('2027-02-28T04:00:00.000Z');
    expect(isActiveAt(start, expiry, '2026-08-31T03:59:59.999Z')).toBe(false);
    expect(isActiveAt(start, expiry, start)).toBe(true);
    expect(isActiveAt(start, expiry, '2027-02-28T03:59:59.999Z')).toBe(true);
    expect(isActiveAt(start, expiry, expiry)).toBe(false);
    expect(daysRemaining(expiry, expiry)).toBe(0);
    expect(daysRemaining(expiry, '2027-02-27T04:00:00.000Z')).toBe(1);
    expect(daysRemaining(expiry, '2027-02-26T04:00:00.001Z')).toBe(2);
  });

  it('formats Malaysian date-time with an explicit MYT label', () => {
    const formatted = formatMalaysiaDateTime('2026-02-28T04:00:00.000Z', 'en');
    expect(formatted).toContain('MYT');
    expect(formatted).toMatch(/2026/);
    expect(formatMalaysiaDateTime('2026-02-28T04:00:00.000Z', 'ms')).toContain('MYT');
  });
});
