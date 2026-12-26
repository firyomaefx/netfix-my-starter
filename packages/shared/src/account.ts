import { z } from 'zod';

export const accountStatusSchema = z.enum(['active', 'suspended', 'deleted', 'deletion_pending']);
export const authIdentityKindSchema = z.enum(['email', 'phone', 'external']);
export const identityAssuranceSchema = z.enum(['self_reported', 'locally_observed', 'verified_integration']);

export const normalizedEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email()
  .max(254);

export const normalizeMalaysianPhone = (input: string): string | null => {
  let digits = input.replace(/[^0-9+]/g, '').trim();
  if (digits.startsWith('+60')) digits = digits.slice(1);
  if (digits.startsWith('60')) digits = digits;
  else if (digits.startsWith('0')) digits = '60' + digits.slice(1);
  else if (/^[1][0-9]{7,10}$/.test(digits)) digits = '60' + digits;
  if (!/^60[1][0-9]{7,9}$/.test(digits)) return null;
  return '+' + digits;
};

export const registerAccountSchema = z.object({
  locale: z.enum(['en', 'ms']).default('en'),
  email: normalizedEmailSchema.optional(),
  phone: z.string().trim().min(8).max(30).optional(),
  consent: z.object({ accepted: z.literal(true), version: z.string().min(1).max(40) }),
}).refine((value) => Boolean(value.email || value.phone), { message: 'Email or phone is required' });
export type RegisterAccountInput = z.infer<typeof registerAccountSchema>;

export const customerDeviceInputSchema = z.object({
  productId: z.enum(['mobile', 'home_wifi', 'mobile_broadband']),
  displayName: z.string().trim().min(1).max(80),
  manufacturer: z.string().trim().max(50).default(''),
  model: z.string().trim().max(100).default(''),
  firmwareOrOs: z.string().trim().max(60).default(''),
  providerName: z.string().trim().max(80).default(''),
  identityAssurance: identityAssuranceSchema.default('self_reported'),
  confirmedByUser: z.literal(true),
});
export type CustomerDeviceInput = z.infer<typeof customerDeviceInputSchema>;

export const claimAnonymousSessionSchema = z.object({
  diagnosticSessionId: z.string().uuid(),
  diagnosticSessionToken: z.string().min(20).max(256),
  deviceId: z.string().uuid().optional(),
});
export type ClaimAnonymousSessionInput = z.infer<typeof claimAnonymousSessionSchema>;
