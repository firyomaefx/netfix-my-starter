import { z } from 'zod';
import {
  LIMITS,
  LOCALES,
  MAX_MEASUREMENT_BUDGET_BYTES,
  MAX_MEASUREMENT_SUBMISSION_BYTES,
  MEASUREMENT_PROFILE_IDS,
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

export const throughputConfidenceSchema = z.enum(['none', 'low', 'medium', 'high']);
export type ThroughputConfidence = z.infer<typeof throughputConfidenceSchema>;

export const testMetricsSchema = z.object({
  downloadMbps: z.number().min(0).max(100000).nullable(),
  uploadMbps: z.number().min(0).max(100000).nullable(),
  httpRttMs: z.number().min(0).max(60000).nullable(),
  httpVariationMs: z.number().min(0).max(60000).nullable(),
  loadedRttMs: z.number().min(0).max(60000).nullable().optional(),
  loadedDownloadRttMs: z.number().min(0).max(60000).nullable().optional(),
  loadedUploadRttMs: z.number().min(0).max(60000).nullable().optional(),
  /** HTTP probes cannot measure packet loss. Only null (not measured) is accepted. */
  packetLossPercent: z.null().optional(),
  /** Up to 200: bounded stability probes allow at most 120 latency samples. */
  idleRttSampleCount: z.number().int().min(0).max(200).default(0),
  loadedRttSampleCount: z.number().int().min(0).max(400).optional(),
  downloadSampleCount: z.number().int().min(0).max(100).default(0),
  uploadSampleCount: z.number().int().min(0).max(100).default(0),
});
export type TestMetricsInput = z.infer<typeof testMetricsSchema>;

export const testQualitySchema = z.object({
  complete: z.boolean(),
  cancelled: z.boolean().default(false),
  timedOut: z.boolean().default(false),
  /** Background throttling / hidden tab made a bounded probe inconclusive. */
  inconclusive: z.boolean().optional(),
  throughputConfidence: throughputConfidenceSchema.optional(),
  interruptionCount: z.number().int().min(0).max(10000).optional(),
  flags: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
});
export type TestQualityInput = z.infer<typeof testQualitySchema>;

/**
 * POST /api/v1/diagnostic-sessions/:id/test-results
 * The browser never supplies provenance: the server records browser submissions as `browser_reported`.
 * Ticket fields are required for `http-meter-v2` submissions and ignored otherwise.
 */
export const submitTestResultSchema = z.object({
  scope: z.enum(['local-development', 'authorized-internet']),
  method: z.string().trim().min(1).max(60),
  adapterVersion: z.string().trim().min(1).max(40),
  metrics: testMetricsSchema,
  quality: testQualitySchema,
  bytesDownloaded: z.number().int().min(0).max(MAX_MEASUREMENT_SUBMISSION_BYTES),
  bytesUploaded: z.number().int().min(0).max(MAX_MEASUREMENT_SUBMISSION_BYTES),
  budgetBytes: z.number().int().min(1).max(MAX_MEASUREMENT_SUBMISSION_BYTES),
  clientStartedAt: isoDateString.nullable().optional(),
  clientFinishedAt: isoDateString.nullable().optional(),
  ticketId: z.string().uuid().optional(),
  profileId: z.enum(MEASUREMENT_PROFILE_IDS).optional(),
  profileVersion: z.string().trim().min(1).max(20).optional(),
}).superRefine((value, ctx) => {
  // Legacy local probe submissions keep their tight Phase 1 ceiling. Larger byte counts
  // are accepted by the schema only for ticket-governed meter runs, where the server
  // checks reported bytes against the ticket ledger.
  if (value.method === 'http-meter-v2') return;
  const limit = MAX_MEASUREMENT_BUDGET_BYTES;
  if (value.bytesDownloaded > limit) {
    ctx.addIssue({ code: 'custom', path: ['bytesDownloaded'], message: 'Download bytes exceed the legacy probe maximum.' });
  }
  if (value.bytesUploaded > limit) {
    ctx.addIssue({ code: 'custom', path: ['bytesUploaded'], message: 'Upload bytes exceed the legacy probe maximum.' });
  }
  if (value.budgetBytes > limit) {
    ctx.addIssue({ code: 'custom', path: ['budgetBytes'], message: 'Budget exceeds the legacy probe maximum.' });
  }
});
export type SubmitTestResultInput = z.infer<typeof submitTestResultSchema>;

/** POST /api/v1/diagnostic-sessions/:id/measurement-tickets */
export const createMeasurementTicketSchema = z.object({
  profileId: z.enum(MEASUREMENT_PROFILE_IDS),
  /** Must be true only for profiles whose consent field is "explicit". */
  explicitConsent: z.boolean().default(false),
});
export type CreateMeasurementTicketInput = z.infer<typeof createMeasurementTicketSchema>;

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId?: string;
    details?: unknown;
  };
}
