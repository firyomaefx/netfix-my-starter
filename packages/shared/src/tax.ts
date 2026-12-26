/**
 * Tax configuration placeholders.
 *
 * The business has NOT confirmed SST registration or its legal tax classification.
 * Until that is confirmed by the owner and a Malaysian tax adviser:
 * - active configuration is "not registered" (no tax is collected or remitted), and
 * - displayed prices stay final and tax-inclusive.
 * The 8% SST figure below is a planning scenario only (master spec 11.2), not a legal conclusion.
 */
export interface TaxConfiguration {
  readonly status: 'not_registered' | 'registered';
  readonly registered: boolean;
  /** Rate in basis points (800 = 8.00%). Applied only when registered and effective. */
  readonly rateBps: number;
  /** ISO instant when this configuration takes effect; null means planning placeholder only. */
  readonly effectiveDate: string | null;
  readonly noteKey: string;
}

export const ACTIVE_TAX_CONFIG: TaxConfiguration = Object.freeze({
  status: 'not_registered',
  registered: false,
  rateBps: 0,
  effectiveDate: null,
  noteKey: 'tax.notRegistered',
});

/** Illustrative scenario inputs from the master spec (8% SST included in the final price). */
export const PLANNING_SST_ASSUMPTION = Object.freeze({
  rateBps: 800,
  illustrativeOnly: true,
  note: 'Planning assumption only. Verify registration, classification, rate and effective date with Malaysian Customs/a tax adviser before collecting tax.',
});

export interface InclusiveTaxBreakdown {
  readonly grossSen: number;
  readonly baseSen: number;
  readonly taxSen: number;
  readonly rateBps: number;
}

/**
 * Split a tax-inclusive gross amount into net base and tax using integer sen and half-up rounding.
 * base = round(gross * 10000 / (10000 + rateBps)); tax = gross - base.
 * Example at 8%: 990 -> base 917 sen, tax 73 sen; 1990 -> base 1843 sen, tax 147 sen.
 */
export function computeInclusiveTax(grossSen: number, rateBps: number): InclusiveTaxBreakdown {
  if (!Number.isSafeInteger(grossSen) || grossSen < 0) throw new TypeError('grossSen must be a safe non-negative integer');
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10000) throw new TypeError('rateBps must be an integer between 0 and 10000');
  const baseSen = rateBps === 0 ? grossSen : Math.round((grossSen * 10000) / (10000 + rateBps));
  return { grossSen, baseSen, taxSen: grossSen - baseSen, rateBps };
}
