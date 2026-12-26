export interface FeatureGateEnv {
  AI_ASSISTANCE_ENABLED?: string;
  TURNSTILE_ENABLED?: string;
  TURNSTILE_SECRET?: string;
  MEASUREMENT_INTERNET_ENABLED?: string;
}

export function aiAssistanceEnabled(env: FeatureGateEnv): boolean {
  return env.AI_ASSISTANCE_ENABLED === 'true';
}

export function turnstileEnabled(env: FeatureGateEnv): boolean {
  return env.TURNSTILE_ENABLED === 'true' && Boolean((env.TURNSTILE_SECRET ?? '').trim());
}

export function internetMeasurementExplicitlyEnabled(env: FeatureGateEnv): boolean {
  return env.MEASUREMENT_INTERNET_ENABLED === 'true';
}

export function emergencyDisableStatus(env: FeatureGateEnv) {
  return Object.freeze({
    ai: aiAssistanceEnabled(env) ? 'enabled' : 'disabled',
    turnstile: turnstileEnabled(env) ? 'enabled' : 'disabled',
    internetMeasurement: internetMeasurementExplicitlyEnabled(env) ? 'configured-but-origin-gated' : 'disabled',
  });
}
