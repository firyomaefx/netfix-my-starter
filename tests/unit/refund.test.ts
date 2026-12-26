import { describe, expect, it } from 'vitest';
import { calculateRemainingEntitlement, refundIsWithinSevenDays } from '@netfix/shared';

describe('seven-day refund and entitlement recalculation', () => {
  it('revokes only the refunded purchase and preserves unrelated active purchases', () => {
    const result = calculateRemainingEntitlement([
      { purchaseId: 'p1', startsAt: '2026-01-01T00:00:00Z', expiresAt: '2026-07-01T00:00:00Z', refunded: true },
      { purchaseId: 'p2', startsAt: '2026-02-01T00:00:00Z', expiresAt: '2026-08-01T00:00:00Z', refunded: false },
    ], '2026-03-01T00:00:00Z');
    expect(result).toEqual({ activePurchaseIds: ['p2'], active: true });
  });

  it('accepts requests within the inclusive seven-day window only', () => {
    expect(refundIsWithinSevenDays('2026-03-01T00:00:00Z', '2026-03-08T00:00:00Z')).toBe(true);
    expect(refundIsWithinSevenDays('2026-03-01T00:00:00Z', '2026-03-08T00:00:00.001Z')).toBe(false);
    expect(refundIsWithinSevenDays('2026-03-01T00:00:00Z', '2026-02-28T00:00:00Z')).toBe(false);
  });
});
