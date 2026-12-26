export interface TurnstileVerification {
  ok: boolean;
  reason: 'disabled' | 'missing_token' | 'invalid_token' | 'verified';
}

/**
 * Local-only contract. It never calls Turnstile. A deployed environment must add a
 * server-to-siteverify implementation with timeout, replay protection and secret binding.
 */
export function verifyTurnstileFixture(_token: string | null, enabled: boolean): TurnstileVerification {
  if (!enabled) return { ok: true, reason: 'disabled' };
  return { ok: false, reason: 'missing_token' };
}
