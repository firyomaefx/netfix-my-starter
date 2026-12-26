import { z } from 'zod';
import {
  LIMITS,
  LOCALES,
  MAX_MEASUREMENT_BUDGET_BYTES,
  MODEL_SOURCES,
  PRODUCT_IDS,
  PROVIDER_SOURCES,
  SYMPTOMS,
} from './constants';

const trimmed = (max: number) => z.string().trim().max(max);
const isoDateString = z
  .string()
  .min(1)
  .max(40)
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Invalid ISO date' });

export const productIdSchema = z.enum(PRODUCT_IDS);
export const symptomSchema = z.enum(SYMPTOMS);
export const localeSchema = z.enum(LOCALES);
export const providerSourceSchema = z.enum(PROVIDER_SOURCES);
export const modelSourceSchema = z.enum(MODEL_SOURCES);

export const providerSchema = z.object({
  name: trimmed(LIMITS.maxProviderLength),
  source: providerSourceSchema,
});
export type ProviderInput = z.infer<typeof providerSchema>;

export const deviceSchema = z.object({
  model: trimmed(LIMITS.maxModelLength),
  firmwareOrOs: trimmed(LIMITS.maxFirmwareLength),
  source: modelSourceSchema,
});
export type DeviceInput = z.infer<typeof deviceSchema>;

export const planMbpsSchema = z.number().min(1).max(LIMITS.maxPlanMbps).nullable();

/** POST /api/v1/diagnostic-sessions */
export const createSessionSchema = z.object({
  locale: localeSchema.default('en'),
  product: productIdSchema,
  symptom: symptomSchema,
  provider: providerSchema.optional(),
  planMbps: planMbpsSchema.optional(),
  device: deviceSchema.optional(),
  consent: z.object({
    accepted: z.literal(true),
    version: z.string().min(1).max(40),
  }),
});
export type CreateSessionInput = z.infer<typeof createSessionSchema>;

/** PATCH /api/v1/diagnostic-sessions/:id/context */
export const updateContextSchema = z
  .object({
    symptom: symptomSchema.optional(),
    provider: providerSchema.optional(),
    planMbps: planMbpsSchema.optional(),
    device: deviceSchema.optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: 'At least one context field is required',
  });
export type UpdateContextInput = z.infer<typeof updateContextSchema>;

/** POST /api/v1/diagnostic-sessions/:id/identify */
export const identifySchema = z.object({
  method: z.enum(['manual', 'catalog_search', 'photo_confirmed', 'automatic_router', 'browser_agent']),
  model: trimmed(LIMITS.maxModelLength),
  firmwareOrOs: trimmed(LIMITS.maxFirmwareLength).default(''),
  confirmedByUser: z.literal(true),
});
export type IdentifyInput = z.infer<typeof identifySchema>;

export const testMetricsSchema = z.object({
  downloadMbps: z.number().min(0).max(100000).nullable(),
  uploadMbps: z.number().min(0).max(100000).nullable(),
  httpRttMs: z.number().min(0).max(60000).nullable(),
  httpVariationMs: z.number().min(0).max(60000).nullable(),
  loadedRttMs: z.number().min(0).max(60000).nullable().optional(),
  idleRttSampleCount: z.number().int().min(0).max(100).default(0),
  downloadSampleCount: z.number().int().min(0).max(100).default(0),
  uploadSampleCount: z.number().int().min(0).max(100).default(0),
});
export type TestMetricsInput = z.infer<typeof testMetricsSchema>;

export const testQualitySchema = z.object({
  complete: z.boolean(),
  cancelled: z.boolean().default(false),
  timedOut: z.boolean().default(false),
  flags: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
});
export type TestQualityInput = z.infer<typeof testQualitySchema>;

/**
 * POST /api/v1/diagnostic-sessions/:id/test-results
 * The browser never supplies provenance: the server records browser submissions as `browser_reported`.
 */
export const submitTestResultSchema = z.object({
  scope: z.enum(['local-development', 'authorized-internet']),
  method: z.string().trim().min(1).max(60),
  adapterVersion: z.string().trim().min(1).max(40),
  metrics: testMetricsSchema,
  quality: testQualitySchema,
  bytesDownloaded: z.number().int().min(0).max(MAX_MEASUREMENT_BUDGET_BYTES),
  bytesUploaded: z.number().int().min(0).max(MAX_MEASUREMENT_BUDGET_BYTES),
  budgetBytes: z.number().int().min(1).max(MAX_MEASUREMENT_BUDGET_BYTES),
  clientStartedAt: isoDateString.nullable().optional(),
  clientFinishedAt: isoDateString.nullable().optional(),
});
export type SubmitTestResultInput = z.infer<typeof submitTestResultSchema>;

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId?: string;
    details?: unknown;
  };
}
