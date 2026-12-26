export type PaymentProvider = 'disabled' | 'billplz-sandbox-fixture';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'expired' | 'refunded';

export interface CreatePaymentInput {
  orderId: string;
  customerId: string;
  deviceId: string;
  productId: 'mobile' | 'home_wifi' | 'mobile_broadband';
  amountSen: number;
  idempotencyKey: string;
}

export interface PaymentAdapter {
  provider: PaymentProvider;
  createOrder(input: CreatePaymentInput): Promise<{ providerBillId: string | null; checkoutUrl: string | null; status: PaymentStatus }>;
  verifyCallback(rawBody: string, signature: string | null): Promise<{ valid: boolean; duplicate: boolean; status: PaymentStatus; providerBillId: string | null; amountSen: number | null }>;
}

export function createDisabledPaymentAdapter(): PaymentAdapter {
  return {
    provider: 'disabled',
    async createOrder() {
      throw new Error('Live and sandbox payments are disabled until owner configuration is approved');
    },
    async verifyCallback() {
      return { valid: false, duplicate: false, status: 'failed', providerBillId: null, amountSen: null };
    },
  };
}

export function createBillplzSandboxFixtureAdapter(): PaymentAdapter {
  return {
    provider: 'billplz-sandbox-fixture',
    async createOrder(input) {
      return {
        providerBillId: `sandbox-${input.orderId}`,
        checkoutUrl: null,
        status: 'pending',
      };
    },
    async verifyCallback(rawBody, signature) {
      if (signature !== 'sandbox-signature-valid') {
        return { valid: false, duplicate: false, status: 'failed', providerBillId: null, amountSen: null };
      }
      try {
        const body = JSON.parse(rawBody) as { id?: string; paid?: boolean; amount?: number };
        if (!body.id || typeof body.paid !== 'boolean' || body.amount === undefined || !Number.isSafeInteger(body.amount) || body.amount < 0) {
          return { valid: false, duplicate: false, status: 'failed', providerBillId: null, amountSen: null };
        }
        return { valid: true, duplicate: false, status: body.paid ? 'paid' : 'failed', providerBillId: body.id, amountSen: body.amount as number };
      } catch {
        return { valid: false, duplicate: false, status: 'failed', providerBillId: null, amountSen: null };
      }
    },
  };
}
