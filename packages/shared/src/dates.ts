/**
 * Malaysia calendar-month helpers.
 *
 * Convention:
 * - Instants are stored as UTC ISO-8601 strings. Malaysia civil time is UTC+8 (no DST since 1982;
 *   `Asia/Kuching` / `Asia/Kuala_Lumpur` are both UTC+8).
 * - `addMalaysiaMonths` converts the instant to Malaysian civil date-time, moves to the same civil
 *   day `months` calendar months later, clamps to the last valid day of the target month when that
 *   day does not exist, and keeps the Malaysian wall-clock time-of-day unchanged. It then converts
 *   back to UTC. This makes month-end, leap-year and UTC-midnight boundary cases deterministic.
 * - Examples: 2023-08-31 12:00 MYT + 6 months = 2024-02-29 12:00 MYT (leap year clamp);
 *   2025-08-31 02:00 MYT + 6 months = 2026-02-28 02:00 MYT (non-leap clamp).
 */
export const MALAYSIA_UTC_OFFSET_MINUTES = 480;
const MY_OFFSET_MS = MALAYSIA_UTC_OFFSET_MINUTES * 60 * 1000;
export const MALAYSIA_TIME_ZONE = 'Asia/Kuching';

function parseInstant(iso: string): number {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) throw new TypeError('Invalid ISO date');
  return ms;
}

export function addMalaysiaMonths(iso: string, months = 6): string {
  const ms = parseInstant(iso);
  if (!Number.isInteger(months) || months < 0 || months > 120) throw new TypeError('Invalid months');
  const local = new Date(ms + MY_OFFSET_MS);
  const day = local.getUTCDate();
  const firstOfTarget = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + months, 1));
  const year = firstOfTarget.getUTCFullYear();
  const month = firstOfTarget.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDay);
  const targetUtcMs =
    Date.UTC(
      year,
      month,
      clampedDay,
      local.getUTCHours(),
      local.getUTCMinutes(),
      local.getUTCSeconds(),
      local.getUTCMilliseconds(),
    ) - MY_OFFSET_MS;
  return new Date(targetUtcMs).toISOString();
}

/** Malaysian civil date as YYYY-MM-DD for display, grouping and retention windows. */
export function malaysiaDateKey(iso: string): string {
  const ms = parseInstant(iso);
  const local = new Date(ms + MY_OFFSET_MS);
  return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, '0')}-${String(local.getUTCDate()).padStart(2, '0')}`;
}

/** Malaysian civil date-time in the requested UI language; always labelled MYT. */
export function formatMalaysiaDateTime(iso: string, locale: 'en' | 'ms' = 'en'): string {
  const ms = parseInstant(iso);
  try {
    const formatted = new Intl.DateTimeFormat(locale === 'ms' ? 'ms-MY' : 'en-MY', {
      timeZone: MALAYSIA_TIME_ZONE,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms));
    return `${formatted} MYT`;
  } catch {
    return `${malaysiaDateKey(iso)} MYT`;
  }
}

/** Half-open validity interval [startsAt, expiresAt): active only when start <= now < expiry. */
export function isActiveAt(startsAt: string, expiresAt: string, nowIso: string): boolean {
  const start = parseInstant(startsAt);
  const end = parseInstant(expiresAt);
  const now = parseInstant(nowIso);
  return start <= now && now < end;
}

/** Whole days remaining until expiry, rounded up; 0 when expired. Used for dashboards later. */
export function daysRemaining(expiresAt: string, nowIso: string): number {
  const remaining = parseInstant(expiresAt) - parseInstant(nowIso);
  if (remaining <= 0) return 0;
  return Math.ceil(remaining / 86_400_000);
}
