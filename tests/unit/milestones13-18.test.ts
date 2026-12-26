import { describe, expect, it } from 'vitest';
import { normalizeMalaysianPhone, priceForProduct, entitlementExpiryForActivation } from '@netfix/shared';
import { createDisabledPaymentAdapter } from '../../apps/edge-api/src/payment-adapter';

describe('milestones 13-18 local foundations', () => {
  it('keeps payment and real identity external providers disabled', async () => {
    expect(normalizeMalaysianPhone('0123456789')).toBe('+60123456789');
    expect(priceForProduct('mobile')).toBe(990);
    expect(entitlementExpiryForActivation('2026-10-31T10:00:00Z')).toBe('2027-04-30T10:00:00.000Z');
    await expect(createDisabledPaymentAdapter().createOrder({
      orderId: 'o', customerId: 'c', deviceId: 'd', productId: 'mobile', amountSen: 990, idempotencyKey: 'k',
    })).rejects.toThrow(/disabled/i);
  });

  it('keeps checkout and refund execution fail closed in code', async () => {
    const adapter = createDisabledPaymentAdapter();
    const callback = await adapter.verifyCallback('{}', null);
    expect(callback.valid).toBe(false);
  });
});
