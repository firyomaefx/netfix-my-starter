export interface EntitlementPeriod {
  purchaseId: string;
  startsAt: string;
  expiresAt: string;
  refunded: boolean;
}

export function calculateRemainingEntitlement(
  periods: readonly EntitlementPeriod[],
  nowIso: string,
): { activePurchaseIds: string[]; active: boolean } {
  const now = Date.parse(nowIso);
  if (!Number.isFinite(now)) throw new TypeError('Invalid refund calculation time');
  const activePurchaseIds = periods
    .filter((period) => !period.refunded)
    .filter((period) => Date.parse(period.startsAt) <= now && now < Date.parse(period.expiresAt))
    .map((period) => period.purchaseId);
  return { activePurchaseIds: [...new Set(activePurchaseIds)], active: activePurchaseIds.length > 0 };
}

export function refundIsWithinSevenDays(paidAtIso: string, nowIso: string): boolean {
  const paid = Date.parse(paidAtIso);
  const now = Date.parse(nowIso);
  if (!Number.isFinite(paid) || !Number.isFinite(now)) return false;
  const elapsed = now - paid;
  return elapsed >= 0 && elapsed <= 7 * 24 * 60 * 60 * 1000;
}
