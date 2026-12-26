import { describe, expect, it } from 'vitest';
import { createBillplzSandboxFixtureAdapter, createDisabledPaymentAdapter } from '../../apps/edge-api/src/payment-adapter';

describe('payment provider adapters', () => {
  it('keeps payment disabled until an owner configures a provider', async () => {
    const adapter = createDisabledPaymentAdapter();
    expect(adapter.provider).toBe('disabled');
    await expect(adapter.createOrder({
      orderId: '00000000-0000-4000-8000-000000000001', customerId: 'c', deviceId: 'd', productId: 'mobile', amountSen: 990, idempotencyKey: 'k',
    })).rejects.toThrow(/disabled/i);
  });

  it('only accepts explicitly valid sandbox fixture callbacks', async () => {
    const adapter = createBillplzSandboxFixtureAdapter();
    const invalid = await adapter.verifyCallback('{"id":"sandbox-1","paid":true,"amount":990}', null);
    expect(invalid.valid).toBe(false);

    const valid = await adapter.verifyCallback('{"id":"sandbox-1","paid":true,"amount":990}', 'sandbox-signature-valid');
    expect(valid.valid).toBe(true);
    expect(valid.status).toBe('paid');
    expect(valid.amountSen).toBe(990);

    const malformed = await adapter.verifyCallback('{', 'sandbox-signature-valid');
    expect(malformed.valid).toBe(false);
  });
});
