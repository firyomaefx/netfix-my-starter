import { z } from 'zod';

/**
 * Knowledge base schemas (master spec 7.2).
 * Catalog seeds are `unverified` until official documentation AND device testing support approval.
 * Only `lab_verified` / `pilot_verified` entries for matching prerequisites may ever back a paid fix.
 */
const isoDate = z
  .string()
  .min(1)
  .max(40)
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Invalid ISO date' });

export const REVIEW_STATUSES = ['unverified', 'documented', 'lab_verified', 'pilot_verified', 'disabled'] as const;
export const reviewStatusSchema = z.enum(REVIEW_STATUSES);
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const knowledgeSourceSchema = z.object({
  title: z.string().min(1).max(160),
  url: z.string().url().max(300),
  retrievedAt: isoDate,
  notes: z.string().max(300).optional(),
});

export const slugSchema = z
  .string()
  .min(2)
  .max(60)
  .regex(/^[a-z0-9_]+$/, 'Use lowercase letters, numbers and underscores');

export const providerKindSchema = z.enum(['fixed_broadband', 'mobile_carrier', 'mvno', 'mixed']);

export const providerEntrySchema = z.object({
  id: slugSchema,
  name: z.string().min(1).max(80),
  kind: providerKindSchema,
  officialUrl: z.string().url().max(300),
  reviewStatus: reviewStatusSchema,
  sources: z.array(knowledgeSourceSchema).min(1),
  notes: z.string().max(400),
});
export type ProviderEntry = z.infer<typeof providerEntrySchema>;

export const providersFileSchema = z
  .object({
    version: z.literal(1),
    providers: z.array(providerEntrySchema).min(1),
  })
  .superRefine((file, ctx) => {
    assertUnique(file.providers.map((p) => p.id), 'provider id', ctx);
  });

export const deviceClassSchema = z.enum(['router', 'smartphone']);

export const deviceEntrySchema = z.object({
  id: slugSchema,
  productClass: deviceClassSchema,
  brand: z.string().min(1).max(50),
  model: z.string().min(1).max(100),
  connectionCategories: z.array(z.enum(['mobile', 'home_wifi', 'mobile_broadband'])).min(1),
  firmwareOrOsVariants: z.array(z.string().max(80)).max(12).default([]),
  reviewStatus: reviewStatusSchema,
  sources: z.array(knowledgeSourceSchema).min(1),
  notes: z.string().max(400),
});
export type DeviceEntry = z.infer<typeof deviceEntrySchema>;

export const devicesFileSchema = z
  .object({
    version: z.literal(1),
    devices: z.array(deviceEntrySchema).min(1),
  })
  .superRefine((file, ctx) => {
    assertUnique(file.devices.map((d) => d.id), 'device id', ctx);
    assertUnique(
      file.devices.map((d) => `${d.productClass}:${d.brand}:${d.model}`.toLowerCase()),
      'device brand/model pair',
      ctx,
    );
  });

export const fixRiskSchema = z.enum(['low', 'medium', 'high']);
export const fixSuccessMetricSchema = z.enum([
  'download_mbps',
  'upload_mbps',
  'loaded_latency_ms',
  'idle_latency_ms',
  'jitter_ms',
  'interruptions',
  'stability',
]);

export const fixStepSchema = z.object({
  order: z.number().int().min(1).max(30),
  instructionKey: z.string().min(1).max(160),
  previousValueNoteKey: z.string().min(1).max(160).optional(),
  recoveryKey: z.string().min(1).max(160).optional(),
});

/**
 * Fix versions are immutable once published. Phase 1 ships ZERO fixes; the file is an empty,
 * schema-validated list so no paid eligibility can be manufactured until lab validation exists.
 */
export const fixEntrySchema = z.object({
  id: slugSchema,
  version: z.string().min(1).max(20),
  status: reviewStatusSchema,
  titleKey: z.string().min(1).max(160),
  productIds: z.array(z.enum(['mobile', 'home_wifi', 'mobile_broadband'])).min(1),
  symptomKeys: z.array(z.string().min(1).max(60)).min(1),
  ruleIds: z
    .array(z.string().regex(/^[A-Z]+-[0-9]{3}$/))
    .min(1),
  deviceSelectors: z
    .object({
      deviceIds: z.array(slugSchema).min(1).optional(),
      brands: z.array(z.string().min(1).max(50)).min(1).optional(),
      productClasses: z.array(deviceClassSchema).min(1).optional(),
    })
    .refine((v) => Boolean(v.deviceIds || v.brands || v.productClasses), {
      message: 'A fix version needs an explicit device scope',
    }),
  prerequisites: z.array(z.string().min(1).max(160)).default([]),
  excludedConditions: z.array(z.string().min(1).max(160)).default([]),
  riskLevel: fixRiskSchema,
  saveBeforeKeys: z.array(z.string().min(1).max(160)).default([]),
  steps: z.array(fixStepSchema).min(1),
  successCriteria: z.object({
    metric: fixSuccessMetricSchema,
    direction: z.enum(['increase', 'decrease']),
    minRelativeChangePct: z.number().min(1).max(500).nullable(),
    minAbsoluteChange: z.number().min(0).nullable(),
    minComparableTrials: z.number().int().min(1).max(10).default(3),
    notes: z.string().max(300),
  }),
  recovery: z.string().min(1).max(300),
  sources: z.array(knowledgeSourceSchema).min(1),
  reviewer: z.string().min(1).max(80).nullable(),
  reviewedAt: isoDate.nullable(),
  reviewExpiresAt: isoDate.nullable(),
  testEvidenceNote: z.string().max(400),
});
export type FixEntry = z.infer<typeof fixEntrySchema>;

export const fixesFileSchema = z
  .object({
    version: z.literal(1),
    fixes: z.array(fixEntrySchema),
  })
  .superRefine((file, ctx) => {
    assertUnique(file.fixes.map((f) => `${f.id}@${f.version}`), 'fix id/version', ctx);
  });

/**
 * A fix can back a paid offer only with verified status, a named reviewer, test evidence,
 * an official source and a current (non-expired) review window.
 */
export function isPaidEligibleFixStatus(
  entry: Pick<FixEntry, 'status' | 'reviewer' | 'reviewedAt' | 'reviewExpiresAt' | 'testEvidenceNote' | 'sources'>,
  nowIso: string,
): boolean {
  const nowMs = Date.parse(nowIso);
  const expiryMs = entry.reviewExpiresAt ? Date.parse(entry.reviewExpiresAt) : Number.NaN;
  return (
    Number.isFinite(nowMs) &&
    (entry.status === 'lab_verified' || entry.status === 'pilot_verified') &&
    Boolean(entry.reviewer) &&
    Boolean(entry.reviewedAt) &&
    entry.testEvidenceNote.trim().length > 0 &&
    entry.sources.length > 0 &&
    Number.isFinite(expiryMs) &&
    expiryMs > nowMs
  );
}

function assertUnique(values: string[], label: string, ctx: z.RefinementCtx): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) {
      ctx.addIssue({ code: 'custom', message: `Duplicate ${label}: ${value}` });
    }
    seen.add(value);
  }
}
