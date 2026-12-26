import { z } from 'zod';

export const AI_ASSISTANCE_MODEL = '@cf/aisingapore/gemma-sea-lion-v4-27b-it';
export const AI_ASSISTANCE_MAX_INPUT_CHARS = 4000;
export const AI_ASSISTANCE_MAX_OUTPUT_TOKENS = 1000;

export const aiFindingSchema = z.object({
  status: z.enum(['insufficient_evidence', 'guidance', 'possible_issue']),
  confidence: z.enum(['none', 'low', 'medium']),
  summary: z.string().trim().min(1).max(500),
  nextTests: z.array(z.string().trim().min(1).max(100)).max(6),
  allowedFixIds: z.array(z.string().regex(/^[a-z0-9_]+$/).max(60)).max(6),
  limitations: z.array(z.string().trim().min(1).max(160)).max(8),
});
export type AiFinding = z.infer<typeof aiFindingSchema>;

export interface AiUsage {
  provider: 'cloudflare-workers-ai' | 'disabled' | 'fallback';
  model: string | null;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  actualInputTokens: number | null;
  actualOutputTokens: number | null;
  status: 'disabled' | 'fallback' | 'success' | 'quota_exhausted' | 'provider_error';
}

export interface AiContext {
  locale: 'en' | 'ms';
  product: 'mobile' | 'home_wifi' | 'mobile_broadband';
  symptom: string;
  providerName: string;
  deviceModel: string;
  firmwareOrOs: string;
  planMbps: number | null;
  evidenceSummary: string;
  allowedFixIds: string[];
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.replace(/\s+/g, ' ').length / 4);
}

export function sanitizeAiContext(input: AiContext): AiContext {
  const clean = (value: string, max: number) => value.replace(/[^\p{L}\p{N}\s.,:/_+-]/gu, '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
  return {
    locale: input.locale,
    product: input.product,
    symptom: clean(input.symptom, 60),
    providerName: clean(input.providerName, 80),
    deviceModel: clean(input.deviceModel, 100),
    firmwareOrOs: clean(input.firmwareOrOs, 60),
    planMbps: input.planMbps,
    evidenceSummary: clean(input.evidenceSummary, 800),
    allowedFixIds: input.allowedFixIds.filter((id) => /^[a-z0-9_]{1,60}$/.test(id)).slice(0, 6),
  };
}

export function buildAiPrompt(context: AiContext): string {
  const safe = sanitizeAiContext(context);
  return [
    'You are a safe diagnostic explainer, not an authority and not a payment/refund authority.',
    'Use only the evidence and fix IDs supplied below.',
    'Never invent router settings, measurements, device capabilities, provider faults, or fix IDs.',
    'Never output commands or credentials.',
    'Return JSON matching these fields: status, confidence, summary, nextTests, allowedFixIds, limitations.',
    `locale=${safe.locale}`,
    `product=${safe.product}`,
    `symptom=${safe.symptom}`,
    `provider=${safe.providerName || 'not_confirmed'}`,
    `device=${safe.deviceModel || 'unknown'}`,
    `firmwareOrOs=${safe.firmwareOrOs || 'unknown'}`,
    `planMbps=${safe.planMbps ?? 'unknown'}`,
    `evidence=${safe.evidenceSummary || 'insufficient_evidence'}`,
    `allowedFixIds=${safe.allowedFixIds.join(',') || 'none'}`,
  ].join('\n').slice(0, AI_ASSISTANCE_MAX_INPUT_CHARS);
}

export function deterministicAiFallback(context: AiContext): AiFinding {
  const safe = sanitizeAiContext(context);
  return {
    status: 'guidance',
    confidence: 'none',
    summary: safe.locale === 'ms'
      ? 'Gunakan panduan berasaskan peraturan dan bukti anda. Penilaian AI tidak diperlukan untuk semakan ini.'
      : 'Use the rule-based guidance and your confirmed evidence. AI is not required for this check.',
    nextTests: ['repeat_comparable_test', 'confirm_device_model_and_firmware'],
    allowedFixIds: [],
    limitations: ['AI_not_required', 'no_approved_fix_claimed'],
  };
}

export interface AiAdapter {
  run(context: AiContext, signal?: AbortSignal): Promise<{ finding: AiFinding; usage: AiUsage }>;
}

export function createDisabledAiAdapter(): AiAdapter {
  return {
    async run(context) {
      const prompt = buildAiPrompt(context);
      return {
        finding: deterministicAiFallback(context),
        usage: {
          provider: 'disabled',
          model: null,
          estimatedInputTokens: estimateTokens(prompt),
          estimatedOutputTokens: 0,
          actualInputTokens: null,
          actualOutputTokens: null,
          status: 'disabled',
        },
      };
    },
  };
}
