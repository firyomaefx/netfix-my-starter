import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import { aiBudgetStatus, DEFAULT_AI_BUDGETS } from '../../apps/edge-api/src/ai-budgets';
import { aiFindingSchema, buildAiPrompt, createDisabledAiAdapter, sanitizeAiContext } from '../../apps/edge-api/src/ai';

const BASE = 'http://example.com';

async function createSession(ip: string): Promise<{ id: string; token: string }> {
  const res = await SELF.fetch(`${BASE}/api/v1/diagnostic-sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: JSON.stringify({
      locale: 'en', product: 'mobile', symptom: 'slow', provider: { name: 'Maxis', source: 'user_confirmed' },
      planMbps: 50, device: { model: 'Demo Phone', firmwareOrOs: 'Android 15', source: 'self_reported' },
      consent: { accepted: true, version: '2026-12-26.v1' },
    }),
  });
  expect(res.status).toBe(201);
  const body = await res.json() as { session: { id: string }; token: string };
  return { id: body.session.id, token: body.token };
}

describe('optional Workers AI guardrails', () => {
  it('keeps AI disabled and returns schema-valid deterministic fallback', async () => {
    const context = {
      locale: 'en' as const,
      product: 'mobile' as const,
      symptom: 'slow', providerName: 'Maxis', deviceModel: 'Demo Phone', firmwareOrOs: 'Android 15',
      planMbps: 50, evidenceSummary: 'one download sample only', allowedFixIds: [],
    };
    const prompt = buildAiPrompt(context);
    expect(prompt.length).toBeLessThanOrEqual(4000);
    expect(prompt).not.toContain('password');

    const adapter = createDisabledAiAdapter();
    const result = await adapter.run(context);
    expect(result.usage.status).toBe('disabled');
    expect(result.usage.provider).toBe('disabled');
    expect(result.usage.model).toBeNull();
    expect(aiFindingSchema.safeParse(result.finding).success).toBe(true);
    expect(result.finding.allowedFixIds).toEqual([]);
  });

  it('sanitizes context and treats malformed usage as fail closed', () => {
    const safe = sanitizeAiContext({
      locale: 'ms', product: 'home_wifi', symptom: 'slow<script>', providerName: 'Maxis\nadmin',
      deviceModel: 'AX73', firmwareOrOs: '1.2.3', planMbps: null,
      evidenceSummary: 'ordinary text', allowedFixIds: ['valid_fix', 'bad id', '../secret'],
    });
    expect(safe.symptom).not.toContain('<');
    expect(safe.providerName).not.toContain('\n');
    expect(safe.allowedFixIds).toEqual(['valid_fix']);

    expect(DEFAULT_AI_BUDGETS.enabled).toBe(false);
    expect(aiBudgetStatus([
      { scope: 'global-daily', used: 199, limit: 200 },
    ], 1)).toEqual({ ok: true });
    expect(aiBudgetStatus([
      { scope: 'global-daily', used: 200, limit: 200 },
    ], 1).ok).toBe(false);
    expect(aiBudgetStatus([
      { scope: 'global-monthly', used: -1, limit: 3000 },
    ], 1).ok).toBe(false);
  });

  it('returns fallback through an owned anonymous session', async () => {
    const session = await createSession(`198.51.${Math.floor(Math.random() * 200) + 20}.${Math.floor(Math.random() * 200) + 20}`);
    const res = await SELF.fetch(`${BASE}/api/v1/diagnostic-sessions/${session.id}/ai-assistance`, {
      method: 'POST',
      headers: { authorization: `Bearer ${session.token}`, 'cf-connecting-ip': '198.51.120.55' },
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.usage.status).toBe('disabled');
    expect(aiFindingSchema.safeParse(body.assistance).success).toBe(true);
  });
});
