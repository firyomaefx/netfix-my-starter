export interface TaxSnapshot {
  status: 'not_applicable' | 'applicable' | 'unreviewed';
  rateBps: number;
  grossSen: number;
  taxableBaseSen: number;
  taxSen: number;
  effectiveDate: string | null;
  termsVersion: string;
}

export function addCalendarMonthsUtc(startIso: string, months: number): string {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime()) || !Number.isInteger(months) || months < 1) throw new TypeError('Invalid start or month count');
  const y = start.getUTCFullYear();
  const m = start.getUTCMonth();
  const d = start.getUTCDate();
  const targetMonth = m + months;
  const targetY = y + Math.floor(targetMonth / 12);
  const targetM = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetY, targetM + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetY, targetM, Math.min(d, lastDay), start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds(), start.getUTCMilliseconds())).toISOString();
}

export function entitlementExpiryForActivation(activatedIso: string, months = 6): string {
  return addCalendarMonthsUtc(activatedIso, months);
}

export function inclusiveTaxSnapshot(grossSen: number, rateBps: number, effectiveDate: string | null, termsVersion: string): TaxSnapshot {
  if (!Number.isSafeInteger(grossSen) || grossSen < 0) throw new TypeError('Invalid gross sen');
  if (!Number.isSafeInteger(rateBps) || rateBps < 0 || rateBps > 10000) throw new TypeError('Invalid tax rate');
  if (rateBps === 0) {
    return { status: 'not_applicable', rateBps: 0, grossSen, taxableBaseSen: grossSen, taxSen: 0, effectiveDate, termsVersion };
  }
  const taxableBaseSen = Math.round(grossSen * 10000 / (10000 + rateBps));
  const taxSen = grossSen - taxableBaseSen;
  return { status: 'applicable', rateBps, grossSen, taxableBaseSen, taxSen, effectiveDate, termsVersion };
}

export function priceForProduct(productId: 'mobile' | 'home_wifi' | 'mobile_broadband'): number {
  if (productId === 'mobile') return 990;
  if (productId === 'home_wifi' || productId === 'mobile_broadband') return 1990;
  throw new TypeError('Unknown product');
}
