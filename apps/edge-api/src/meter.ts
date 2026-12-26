import {
  HTTP_METER_ADAPTER_VERSION,
  HTTP_METER_METHOD,
  type MeasurementProfileId,
} from '@netfix/shared';
import {
  PING_ALLOWANCE_BYTES,
  buildTicketLimits,
  getMeasurementProfile,
  type MeasurementProfile,
  type TicketLimits,
} from '@netfix/measurement/profiles';

/** D1 row for one measurement ticket (token hash only; the token is never stored). */
export interface TicketRow {
  id: string;
  session_id: string;
  token_hash: string;
  scope: string;
  provider_id: string;
  profile_id: string;
  profile_version: string;
  method: string;
  adapter_version: string;
  max_download_bytes: number;
  max_upload_bytes: number;
  budget_bytes: number;
  max_ping_requests: number;
  max_download_requests: number;
  max_upload_requests: number;
  max_download_request_bytes: number;
  max_upload_request_bytes: number;
  used_download_bytes: number;
  used_upload_bytes: number;
  ping_requests_used: number;
  download_requests_used: number;
  upload_requests_used: number;
  status: string;
  issued_at: string;
  expires_at: string;
  first_request_at: string | null;
  last_request_at: string | null;
  completed_at: string | null;
  result_measurement_id: string | null;
}

export interface ServerObservation {
  ticketId: string;
  profileId: string;
  profileVersion: string;
  providerId: string;
  endpointOrigin: string;
  /** Bytes the server reserved/served for download payload and ping responses. */
  downloadBytesObserved: number;
  /** Upload bytes the server reserved for accepted upload attempts. */
  uploadBytesObserved: number;
  pingRequests: number;
  downloadRequests: number;
  uploadRequests: number;
  firstRequestAt: string | null;
  lastRequestAt: string | null;
  completedAt: string;
}

export function ticketLimitsFromRow(row: TicketRow): TicketLimits {
  return {
    downloadBytes: row.max_download_bytes,
    uploadBytes: row.max_upload_bytes,
    budgetBytes: row.budget_bytes,
    pingRequests: row.max_ping_requests,
    downloadRequests: row.max_download_requests,
    uploadRequests: row.max_upload_requests,
    maxDownloadRequestBytes: row.max_download_request_bytes,
    maxUploadRequestBytes: row.max_upload_request_bytes,
  };
}

export function profileForTicket(row: TicketRow): MeasurementProfile | null {
  const profile = getMeasurementProfile(row.profile_id);
  if (!profile || profile.version !== row.profile_version) return null;
  return profile;
}

export function ticketTtlMsFor(profile: MeasurementProfile): number {
  return Math.min(600_000, Math.max(180_000, profile.timeoutMs + 60_000));
}

export function ticketExpiryIso(profile: MeasurementProfile, nowMs: number): string {
  return new Date(nowMs + ticketTtlMsFor(profile)).toISOString();
}

export function publicTicket(row: TicketRow, token: string, origin: string, profile: MeasurementProfile) {
  return {
    id: row.id,
    token,
    scope: row.scope,
    profileId: row.profile_id,
    profileVersion: row.profile_version,
    method: row.method,
    adapterVersion: row.adapter_version,
    providerId: row.provider_id,
    issuedAt: row.issued_at,
    expiresAt: row.expires_at,
    limits: ticketLimitsFromRow(row),
    profile,
    endpoints: {
      ping: `${origin}/api/measure/v1/ping`,
      download: `${origin}/api/measure/v1/download`,
      upload: `${origin}/api/measure/v1/upload`,
    },
  };
}

export async function findTicketByToken(db: D1Database, tokenHash: string): Promise<TicketRow | null> {
  return db.prepare('SELECT * FROM measurement_tickets WHERE token_hash = ?1').bind(tokenHash).first<TicketRow>();
}

/**
 * Explains why a conditional reservation did not apply. Never includes token data.
 * `capacity` is true when the row is still active but the requested allowance is exhausted.
 */
export function ticketUnavailableCode(row: TicketRow, nowIso: string): { code: string; status: 403 | 409 } {
  if (row.status === 'completed') return { code: 'ticket_already_used', status: 409 };
  if (row.status === 'cancelled') return { code: 'ticket_cancelled', status: 403 };
  if (row.status === 'expired' || row.expires_at <= nowIso) return { code: 'ticket_expired', status: 403 };
  return { code: 'ticket_allowance_exhausted', status: 403 };
}

/**
 * Atomically reserves one ping and its fixed download allowance. Returns true only if the
 * ticket was active, unexpired and within both request-count and byte limits.
 */
export async function reservePing(db: D1Database, ticketId: string, nowIso: string): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE measurement_tickets
       SET used_download_bytes = used_download_bytes + ?2,
           ping_requests_used = ping_requests_used + 1,
           first_request_at = COALESCE(first_request_at, ?3),
           last_request_at = ?3
       WHERE id = ?1
         AND status = 'active'
         AND expires_at > ?3
         AND ping_requests_used + 1 <= max_ping_requests
         AND used_download_bytes + ?2 <= max_download_bytes`,
    )
    .bind(ticketId, PING_ALLOWANCE_BYTES, nowIso)
    .run();
  return (result.meta?.changes ?? 0) === 1;
}

/** Atomically reserves `bytes` of download payload plus one download request. */
export async function reserveDownload(db: D1Database, ticketId: string, bytes: number, nowIso: string): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE measurement_tickets
       SET used_download_bytes = used_download_bytes + ?2,
           download_requests_used = download_requests_used + 1,
           first_request_at = COALESCE(first_request_at, ?4),
           last_request_at = ?4
       WHERE id = ?1
         AND status = 'active'
         AND expires_at > ?4
         AND ?2 > 0
         AND ?2 <= max_download_request_bytes
         AND download_requests_used + 1 <= max_download_requests
         AND used_download_bytes + ?2 <= max_download_bytes`,
    )
    .bind(ticketId, bytes, nowIso, nowIso)
    .run();
  return (result.meta?.changes ?? 0) === 1;
}

/** Atomically reserves `bytes` of upload payload plus one upload request. */
export async function reserveUpload(db: D1Database, ticketId: string, bytes: number, nowIso: string): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE measurement_tickets
       SET used_upload_bytes = used_upload_bytes + ?2,
           upload_requests_used = upload_requests_used + 1,
           first_request_at = COALESCE(first_request_at, ?4),
           last_request_at = ?4
       WHERE id = ?1
         AND status = 'active'
         AND expires_at > ?4
         AND ?2 > 0
         AND ?2 <= max_upload_request_bytes
         AND upload_requests_used + 1 <= max_upload_requests
         AND used_upload_bytes + ?2 <= max_upload_bytes`,
    )
    .bind(ticketId, bytes, nowIso, nowIso)
    .run();
  return (result.meta?.changes ?? 0) === 1;
}

export function serverObservation(row: TicketRow, endpointOrigin: string, completedAt: string): ServerObservation {
  return {
    ticketId: row.id,
    profileId: row.profile_id,
    profileVersion: row.profile_version,
    providerId: row.provider_id,
    endpointOrigin,
    downloadBytesObserved: row.used_download_bytes,
    uploadBytesObserved: row.used_upload_bytes,
    pingRequests: row.ping_requests_used,
    downloadRequests: row.download_requests_used,
    uploadRequests: row.upload_requests_used,
    firstRequestAt: row.first_request_at,
    lastRequestAt: row.last_request_at,
    completedAt,
  };
}

export { HTTP_METER_ADAPTER_VERSION, HTTP_METER_METHOD, PING_ALLOWANCE_BYTES, buildTicketLimits };
export type { MeasurementProfileId };
