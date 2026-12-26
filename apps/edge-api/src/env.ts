/** Bindings and request-scoped variables for the NetFix MY edge API. */
export interface Env {
  DB: D1Database;
  /** Phase 1 hard kill switch. Never set to "true" without owner approval and completed gates. */
  CHECKOUT_ENABLED?: string;
  /** Informational deployment mode; measurement gating does not trust this alone. */
  MEASUREMENT_MODE?: string;
  /**
   * Local development only. Enables `/api/measure/*` and local result submission solely for
   * loopback hosts. Never configure this variable in a deployed environment.
   */
  LOCAL_MEASUREMENTS?: string;
  /**
   * Authorized internet measurement is a three-part explicit deployment configuration:
   * enabled="true", an exact endpoint origin, and a provider id. All three must be present
   * and the request must arrive on the configured origin. Defaults are off.
   */
  MEASUREMENT_INTERNET_ENABLED?: string;
  /** Exact origin (scheme + host + optional port) that is authorized to serve internet measurement. */
  MEASUREMENT_ENDPOINT_ORIGIN?: string;
  /** Stable provider id recorded with tickets and results, e.g. "netfix-my-edge". */
  MEASUREMENT_PROVIDER_ID?: string;
  AI_ASSISTANCE_ENABLED?: string;
  TURNSTILE_ENABLED?: string;
  TURNSTILE_SECRET?: string;
}

export interface Variables {
  requestId: string;
  startedAt: number;
}

export type AppEnv = { Bindings: Env; Variables: Variables };

export function isLocalMeasurementsEnabled(env: Pick<Env, 'LOCAL_MEASUREMENTS'>): boolean {
  return env.LOCAL_MEASUREMENTS === 'true' || (env.LOCAL_MEASUREMENTS as unknown) === true;
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export function isLoopbackHost(hostname: string): boolean {
  return LOOPBACK_HOSTS.has(hostname.toLowerCase());
}

export function isLoopbackRequest(request: Request): boolean {
  try {
    return isLoopbackHost(new URL(request.url).hostname);
  } catch {
    return false;
  }
}

/** True only when local measurements are explicitly enabled AND the request is on loopback. */
export function localProbeAllowed(env: Pick<Env, 'LOCAL_MEASUREMENTS'>, request: Request): boolean {
  return isLocalMeasurementsEnabled(env) && isLoopbackRequest(request);
}

export type MeasurementRuntime =
  | { scope: 'authorized-internet'; providerId: string; endpointOrigin: string }
  | { scope: 'local-development'; providerId: 'local-development'; endpointOrigin: string }
  | null;

const PROVIDER_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{1,59}$/i;

/** Parses and validates the authorized endpoint configuration. Any missing part disables it. */
export function authorizedInternetOrigin(
  env: Pick<Env, 'MEASUREMENT_INTERNET_ENABLED' | 'MEASUREMENT_ENDPOINT_ORIGIN' | 'MEASUREMENT_PROVIDER_ID'>,
): { origin: string; providerId: string } | null {
  if (env.MEASUREMENT_INTERNET_ENABLED !== 'true') return null;
  const providerId = (env.MEASUREMENT_PROVIDER_ID ?? '').trim();
  const rawOrigin = (env.MEASUREMENT_ENDPOINT_ORIGIN ?? '').trim();
  if (!PROVIDER_ID_PATTERN.test(providerId) || !rawOrigin) return null;
  try {
    const url = new URL(rawOrigin);
    // Authorized internet meter endpoints must use HTTPS and a bare origin.
    if (url.protocol !== 'https:') return null;
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return { origin: url.origin, providerId };
  } catch {
    return null;
  }
}

/**
 * Runtime measurement scope for a request. Authorized internet measurement wins when it is
 * fully configured for this exact origin; otherwise loopback development may be available.
 */
export function resolveMeasurementRuntime(
  env: Pick<Env, 'LOCAL_MEASUREMENTS' | 'MEASUREMENT_INTERNET_ENABLED' | 'MEASUREMENT_ENDPOINT_ORIGIN' | 'MEASUREMENT_PROVIDER_ID'>,
  request: Request,
): MeasurementRuntime {
  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    return null;
  }
  const authorized = authorizedInternetOrigin(env);
  if (authorized && authorized.origin === requestOrigin) {
    return { scope: 'authorized-internet', providerId: authorized.providerId, endpointOrigin: requestOrigin };
  }
  if (localProbeAllowed(env, request)) {
    return { scope: 'local-development', providerId: 'local-development', endpointOrigin: requestOrigin };
  }
  return null;
}
