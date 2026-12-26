import { describe, expect, it } from 'vitest';
import { aiAssistanceEnabled, emergencyDisableStatus, turnstileEnabled } from '../../apps/edge-api/src/feature-gates';

describe('staging emergency feature gates', () => {
  it('fails closed unless explicit settings are complete', () => {
    expect(aiAssistanceEnabled({ AI_ASSISTANCE_ENABLED: 'true' })).toBe(true);
    expect(aiAssistanceEnabled({ AI_ASSISTANCE_ENABLED: 'false' })).toBe(false);
    expect(aiAssistanceEnabled({})).toBe(false);
    expect(turnstileEnabled({ TURNSTILE_ENABLED: 'true', TURNSTILE_SECRET: 'secret' })).toBe(true);
    expect(turnstileEnabled({ TURNSTILE_ENABLED: 'true' })).toBe(false);
  });

  it('reports measurement as origin-gated after explicit flag only', () => {
    expect(emergencyDisableStatus({ MEASUREMENT_INTERNET_ENABLED: 'true' })).toEqual({
      ai: 'disabled', turnstile: 'disabled', internetMeasurement: 'configured-but-origin-gated',
    });
  });
});
