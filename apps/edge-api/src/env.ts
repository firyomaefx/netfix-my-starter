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
