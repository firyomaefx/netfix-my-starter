import type { Locale, ProductId, Symptom, ThroughputConfidence } from '@netfix/shared';
import type { DiagnosisResult, DiagnosticContext, MeasurementMetrics, MeasurementQuality } from '@netfix/rules';
import type { MeasurementResult, MeterTicket, PublicProfileSummary } from '@netfix/measurement';

/** Typed client for the same-origin v1 API. No third-party origins are contacted. */

export interface HealthResponse {
  status: 'ok';
  app: string;
  version: string;
  phase: string;
  time: string;
  rulesVersion: string;
  consentVersion: string;
  noticeVersion: string;
  measurement: {
    internetMeasurementEnabled: boolean;
    authorizedEndpointConfigured: boolean;
    authorizedOriginConfigured: boolean;
    localDevelopmentEnabled: boolean;
    scope: string;
    reason: string;
    meterMethod: string;
    meterVersion: string;
    profiles: PublicProfileSummary[];
  };
  checkoutEnabled: boolean;
  paymentsKillSwitch: string;
  catalog: { providers: number; devices: number; fixes: number; verifiedFixes: number };
}

export interface NetworkContextEstimate {
  asn: number | null;
  organization: string | null;
  providerId: string | null;
  providerName: string | null;
  matchConfidence: 'low' | 'none';
}

export interface NetworkContextResponse {
  source: 'estimated_from_edge' | 'unavailable';
  estimated: NetworkContextEstimate | null;
  country: string | null;
  colo: string | null;
  userConfirmationRequired: true;
  heuristic: true;
  noteKey: string;
  asOf: string;
}

export interface ProviderCatalogEntry {
  id: string;
  name: string;
  kind: string;
  officialUrl: string;
  reviewStatus: string;
  verified: boolean;
  notes: string;
}

export interface DeviceCatalogEntry {
  id: string;
  productClass: 'router' | 'smartphone';
  brand: string;
  model: string;
  connectionCategories: string[];
  reviewStatus: string;
  verified: boolean;
  notes: string;
}

export interface SessionProvider {
  name: string;
  source: 'none' | 'estimated_from_edge' | 'user_confirmed';
}

export interface SessionDevice {
  model: string;
  firmwareOrOs: string;
  source: 'unknown' | 'self_reported';
  identifyMethod: string | null;
  identifiedAt: string | null;
}

export interface DiagnosticSession {
  id: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  locale: Locale;
  product: ProductId;
  symptom: Symptom;
  provider: SessionProvider;
  planMbps: number | null;
  device: SessionDevice;
  consentVersion: string;
  noticeVersion: string;
  status: 'created' | 'measured' | 'analyzed';
}

export interface CreateSessionResponse {
  session: DiagnosticSession;
  token: string;
  tokenNoticeKey: string;
}

export interface SessionStateResponse {
  session: DiagnosticSession;
  analysisAvailable: boolean;
  latestMeasurementId: string | null;
}

export interface MeasurementRecord {
  id: string;
  scope: 'local-development' | 'authorized-internet';
  provenance: 'browser_reported' | 'measurement_endpoint_observed';
  method: string;
  adapterVersion: string;
  metrics: MeasurementMetrics;
  quality: MeasurementQuality & {
    inconclusive?: boolean;
    throughputConfidence?: ThroughputConfidence;
    interruptionCount?: number;
  };
  bytesDownloaded: number;
  bytesUploaded: number;
  budgetBytes: number;
  clientStartedAt: string | null;
  clientFinishedAt: string | null;
  receivedAt: string;
}

export interface Report {
  id: string;
  sessionId: string;
  generatedAt: string;
  rulesVersion: string;
  outcome: 'no_measurement' | 'local_development_only' | 'internet_incomplete' | 'findings_available';
  context: DiagnosticContext;
  diagnosis: DiagnosisResult;
  measurement: MeasurementRecord | null;
}

export interface ReportResponse {
  report: Report;
}

export interface CreateSessionInput {
  locale: Locale;
  product: ProductId;
  symptom: Symptom;
  provider?: SessionProvider;
  planMbps?: number | null;
  device?: { model: string; firmwareOrOs: string; source: 'unknown' | 'self_reported' };
  consent: { accepted: true; version: string };
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ErrorEnvelope {
  error?: { code?: unknown; message?: unknown; details?: unknown; requestId?: unknown };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...init,
      headers: { Accept: 'application/json', ...(init.headers ?? {}) },
    });
  } catch {
    throw new ApiError(0, 'network_error', 'The server could not be reached.');
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const envelope = (body ?? {}) as ErrorEnvelope;
    const code = typeof envelope.error?.code === 'string' ? envelope.error.code : `http_${response.status}`;
    const message = typeof envelope.error?.message === 'string' ? envelope.error.message : response.statusText || 'Request failed';
    const requestId = typeof envelope.error?.requestId === 'string' ? envelope.error.requestId : undefined;
    throw new ApiError(response.status, code, message, envelope.error?.details, requestId);
  }
  return body as T;
}

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

function jsonInit(method: string, body: unknown, token?: string): RequestInit {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(token ? authHeaders(token) : {}) };
  return { method, headers, body: JSON.stringify(body) };
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/api/v1/health');
}

export function getNetworkContext(): Promise<NetworkContextResponse> {
  return request<NetworkContextResponse>('/api/v1/network-context');
}

export async function getProviders(): Promise<ProviderCatalogEntry[]> {
  const data = await request<{ providers: ProviderCatalogEntry[] }>('/api/v1/catalog/providers');
  return data.providers;
}

export async function searchDevices(query: string, signal?: AbortSignal): Promise<DeviceCatalogEntry[]> {
  const params = new URLSearchParams({ q: query.slice(0, 80), limit: '6' });
  const data = await request<{ devices: DeviceCatalogEntry[] }>(`/api/v1/catalog/devices?${params.toString()}`, { signal });
  return data.devices;
}

export function createSession(input: CreateSessionInput): Promise<CreateSessionResponse> {
  return request<CreateSessionResponse>('/api/v1/diagnostic-sessions', jsonInit('POST', input));
}

export function getSession(id: string, token: string): Promise<SessionStateResponse> {
  return request<SessionStateResponse>(`/api/v1/diagnostic-sessions/${encodeURIComponent(id)}`, { headers: authHeaders(token) });
}

export function identifyDevice(
  id: string,
  token: string,
  input: { method: 'manual' | 'catalog_search' | 'photo_confirmed'; model: string; firmwareOrOs: string; confirmedByUser: true },
): Promise<{ session: DiagnosticSession }> {
  return request<{ session: DiagnosticSession }>(
    `/api/v1/diagnostic-sessions/${encodeURIComponent(id)}/identify`,
    jsonInit('POST', input, token),
  );
}

/**
 * Issues a one-use measurement ticket for a single profile run. Hard byte, request and
 * timeout limits come from the server. Profiles marked `consent: 'explicit'` require
 * `explicitConsent: true` after the UI has shown their data cost.
 */
export function createMeasurementTicket(
  id: string,
  token: string,
  profileId: string,
  explicitConsent = false,
): Promise<{ ticket: MeterTicket }> {
  return request<{ ticket: MeterTicket }>(
    `/api/v1/diagnostic-sessions/${encodeURIComponent(id)}/measurement-tickets`,
    jsonInit('POST', { profileId, explicitConsent }, token),
  );
}

export async function submitLocalTestResult(
  id: string,
  token: string,
  result: MeasurementResult,
): Promise<{ measurement: MeasurementRecord }> {
  // Only documented fields are sent. Provenance is assigned by the server, never by the browser.
  const payload = {
    scope: result.scope,
    method: result.method,
    adapterVersion: result.adapterVersion,
    metrics: result.metrics,
    quality: result.quality,
    bytesDownloaded: result.bytesDownloaded,
    bytesUploaded: result.bytesUploaded,
    budgetBytes: result.budgetBytes,
    clientStartedAt: result.clientStartedAt,
    clientFinishedAt: result.clientFinishedAt,
    ...(result.method === 'http-meter-v2'
      ? { ticketId: result.ticketId, profileId: result.profileId, profileVersion: result.profileVersion }
      : {}),
  };
  return request<{ measurement: MeasurementRecord }>(
    `/api/v1/diagnostic-sessions/${encodeURIComponent(id)}/test-results`,
    jsonInit('POST', payload, token),
  );
}

export function analyzeSession(id: string, token: string): Promise<ReportResponse> {
  return request<ReportResponse>(`/api/v1/diagnostic-sessions/${encodeURIComponent(id)}/analyze`, {
    method: 'POST',
    headers: authHeaders(token),
  });
}

export function getReport(id: string, token: string): Promise<ReportResponse> {
  return request<ReportResponse>(`/api/v1/diagnostic-sessions/${encodeURIComponent(id)}/report`, {
    headers: authHeaders(token),
  });
}
