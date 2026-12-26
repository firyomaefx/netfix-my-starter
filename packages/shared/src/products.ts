import { PRODUCT_IDS, type ProductId } from './constants';

export interface ProductDefinition {
  readonly id: ProductId;
  /** i18n key for the customer-facing product name. */
  readonly nameKey: string;
  /** i18n key for the short connection label. */
  readonly shortNameKey: string;
  /** Final customer-facing price in sen, inclusive of applicable taxes. */
  readonly priceSen: number;
  /** Calendar months of validity, never fixed days. */
  readonly validityMonths: number;
  readonly licenseUnit: 'smartphone' | 'router';
  readonly connectionCategory: 'mobile' | 'home_wifi' | 'cellular_broadband';
  readonly renewal: 'manual';
  readonly taxInclusive: true;
}

/**
 * Business invariants (master spec 3.1):
 * - mobile RM9.90, both router products RM19.90, final prices inclusive of applicable taxes.
 * - six calendar months per licensed device, manual renewal, never auto-recurring.
 */
export const PRODUCTS: Readonly<Record<ProductId, ProductDefinition>> = Object.freeze({
  mobile: Object.freeze({
    id: 'mobile',
    nameKey: 'product.mobile.name',
    shortNameKey: 'product.mobile.short',
    priceSen: 990,
    validityMonths: 6,
    licenseUnit: 'smartphone',
    connectionCategory: 'mobile',
    renewal: 'manual',
    taxInclusive: true,
  }),
  home_wifi: Object.freeze({
    id: 'home_wifi',
    nameKey: 'product.home_wifi.name',
    shortNameKey: 'product.home_wifi.short',
    priceSen: 1990,
    validityMonths: 6,
    licenseUnit: 'router',
    connectionCategory: 'home_wifi',
    renewal: 'manual',
    taxInclusive: true,
  }),
  mobile_broadband: Object.freeze({
    id: 'mobile_broadband',
    nameKey: 'product.mobile_broadband.name',
    shortNameKey: 'product.mobile_broadband.short',
    priceSen: 1990,
    validityMonths: 6,
    licenseUnit: 'router',
    connectionCategory: 'cellular_broadband',
    renewal: 'manual',
    taxInclusive: true,
  }),
});

export function isProductId(value: unknown): value is ProductId {
  return typeof value === 'string' && (PRODUCT_IDS as readonly string[]).includes(value);
}

/** Format integer sen as Malaysian ringgit, e.g. 990 -> "RM9.90". No floating-point currency math. */
export function money(sen: number): string {
  if (!Number.isSafeInteger(sen) || sen < 0) throw new TypeError('Amount must be a non-negative integer in sen');
  return `RM${Math.floor(sen / 100)}.${String(sen % 100).padStart(2, '0')}`;
}

export function productList(): ProductDefinition[] {
  return PRODUCT_IDS.map((id) => PRODUCTS[id]);
}
