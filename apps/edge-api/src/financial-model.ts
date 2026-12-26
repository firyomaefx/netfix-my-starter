export interface FinancialProjectionInput {
  paidLicences: number;
  mobileMixPct: number;
  mobileConversionPct: number;
  routerConversionPct: number;
  refundRatePct: number;
  paymentFeeSenPerOrder: number;
  freeCostSenPerFreeDiagnosis: number;
  completedFreeDiagnoses: number;
  paidServiceCostSenPerSale: number;
  supportCostSenPerSale: number;
  marketingCostSenPerSale: number;
  maintenanceReserveSenPerSale: number;
  fixedMonthlyExpenseSen: number;
  taxRegistered: boolean;
  taxRateBps: number;
}

export interface FinancialProjection {
  mobilePaidLicences: number;
  routerPaidLicences: number;
  grossRevenueSen: number;
  taxComponentSen: number;
  netRevenueSen: number;
  freeDiagnosisCostSen: number;
  paymentFeeSen: number;
  paidServiceCostSen: number;
  supportCostSen: number;
  marketingCostSen: number;
  refundProvisionSen: number;
  maintenanceReserveSen: number;
  fixedExpenseSen: number;
  estimatedOperatingSurplusSen: number;
  mobileGrossRevenueSen: number;
  routerGrossRevenueSen: number;
}

export function projectFinancials(input: FinancialProjectionInput): FinancialProjection {
  if (!Number.isSafeInteger(input.paidLicences) || input.paidLicences < 0) throw new TypeError('Invalid paid licences');
  if (input.mobileMixPct < 0 || input.mobileMixPct > 100) throw new TypeError('Invalid mobile mix');
  const mobilePaid = Math.round(input.paidLicences * input.mobileMixPct / 100);
  const routerPaid = input.paidLicences - mobilePaid;
  const mobileGross = mobilePaid * 990;
  const routerGross = routerPaid * 1990;
  const gross = mobileGross + routerGross;
  let taxComponent = 0;
  if (input.taxRegistered && input.taxRateBps > 0) {
    taxComponent = gross - Math.round(gross * 10000 / (10000 + input.taxRateBps));
  }
  const net = gross - taxComponent;
  const paidCount = input.paidLicences;
  const refundProvision = Math.round(gross * input.refundRatePct / 100);
  const paymentFee = paidCount * input.paymentFeeSenPerOrder;
  const freeCost = input.completedFreeDiagnoses * input.freeCostSenPerFreeDiagnosis;
  const paidService = paidCount * input.paidServiceCostSenPerSale;
  const support = paidCount * input.supportCostSenPerSale;
  const marketing = paidCount * input.marketingCostSenPerSale;
  const reserve = paidCount * input.maintenanceReserveSenPerSale;
  const surplus = net - paymentFee - freeCost - paidService - support - marketing - refundProvision - reserve - input.fixedMonthlyExpenseSen;
  return {
    mobilePaidLicences: mobilePaid,
    routerPaidLicences: routerPaid,
    grossRevenueSen: gross,
    taxComponentSen: taxComponent,
    netRevenueSen: net,
    freeDiagnosisCostSen: freeCost,
    paymentFeeSen: paymentFee,
    paidServiceCostSen: paidService,
    supportCostSen: support,
    marketingCostSen: marketing,
    refundProvisionSen: refundProvision,
    maintenanceReserveSen: reserve,
    fixedExpenseSen: input.fixedMonthlyExpenseSen,
    estimatedOperatingSurplusSen: surplus,
    mobileGrossRevenueSen: mobileGross,
    routerGrossRevenueSen: routerGross,
  };
}
