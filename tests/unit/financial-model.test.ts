import { describe, expect, it } from 'vitest';
import { projectFinancials } from '../../apps/edge-api/src/financial-model';
import { adminCan, requireAdminRole } from '../../apps/edge-api/src/admin-rbac';

describe('financial projections and admin RBAC', () => {
  const base = {
    mobileMixPct: 60,
    mobileConversionPct: 5,
    routerConversionPct: 10,
    refundRatePct: 7,
    paymentFeeSenPerOrder: 135,
    freeCostSenPerFreeDiagnosis: 10,
    completedFreeDiagnoses: 1600,
    paidServiceCostSenPerSale: 50,
    supportCostSenPerSale: 100,
    marketingCostSenPerSale: 250,
    maintenanceReserveSenPerSale: 100,
    fixedMonthlyExpenseSen: 25000,
    taxRegistered: false,
    taxRateBps: 800,
  };

  it('does not invent tax or profit and returns integer sen projections', () => {
    const p = projectFinancials({ ...base, paidLicences: 100 });
    expect(p.grossRevenueSen).toBe(60 * 990 + 40 * 1990);
    expect(p.taxComponentSen).toBe(0);
    expect(Number.isSafeInteger(p.estimatedOperatingSurplusSen)).toBe(true);
  });

  it('scales paid-license scenarios predictably', () => {
    for (const paidLicences of [100,500,1000,5000,10000]) {
      const p = projectFinancials({ ...base, paidLicences });
      expect(p.mobilePaidLicences).toBe(Math.round(paidLicences * 0.6));
      expect(p.routerPaidLicences).toBe(paidLicences - p.mobilePaidLicences);
      expect(p.grossRevenueSen).toBe(p.mobileGrossRevenueSen + p.routerGrossRevenueSen);
    }
  });

  it('limits privileged refund and setting actions', () => {
    expect(adminCan('owner','disburse_refunds')).toBe(true);
    expect(adminCan('refund_reviewer','disburse_refunds')).toBe(false);
    expect(requireAdminRole('knowledge_reviewer','manage_knowledge')).toBe(true);
    expect(requireAdminRole('support','manage_settings')).toBe(false);
  });
});
