import { MEASUREMENT_ADAPTER_VERSION } from '@netfix/shared';

const MB = 1_000_000;

/**
 * Engineering data budgets from master spec 5.2 (decimal MB). These are tunable targets,
 * not promises about test accuracy or customer data use.
 */
export const DATA_BUDGETS = Object.freeze({
  'mobile-quick': Object.freeze({ minBytes: 2 * MB, targetBytes: 3 * MB, maxBytes: 5 * MB, consent: 'standard', noteKey: 'budget.mobileQuick' }),
  'mobile-free': Object.freeze({ minBytes: 10 * MB, targetBytes: 12 * MB, maxBytes: 20 * MB, consent: 'standard', noteKey: 'budget.mobileFree' }),
  'mobile-advanced': Object.freeze({ minBytes: 50 * MB, targetBytes: 60 * MB, maxBytes: 100 * MB, consent: 'explicit', noteKey: 'budget.mobileAdvanced' }),
  'mobile-full-5g': Object.freeze({ minBytes: 100 * MB, targetBytes: 100 * MB, maxBytes: 300 * MB, consent: 'explicit', noteKey: 'budget.mobileFull5g' }),
  'home-router': Object.freeze({ minBytes: 50 * MB, targetBytes: 60 * MB, maxBytes: 200 * MB, consent: 'explicit', noteKey: 'budget.homeRouter' }),
  'stability-light': Object.freeze({ minBytes: 1 * MB, targetBytes: 2 * MB, maxBytes: 5 * MB, consent: 'standard', noteKey: 'budget.stabilityLight' }),
});

export type DataBudgetProfile = keyof typeof DATA_BUDGETS;

export const LOCAL_DEVELOPMENT_PROBE = Object.freeze({
  scope: 'local-development' as const,
  method: 'http-loopback-v1' as const,
  adapterVersion: MEASUREMENT_ADAPTER_VERSION,
  providerId: 'local-development',
  pingPath: '/api/measure/ping',
  downloadPath: '/api/measure/download',
  uploadPath: '/api/measure/upload',
  pingRequests: 5,
  downloadBytes: 1024 * 1024,
  uploadBytes: 1024 * 1024,
  overheadAllowanceBytes: 64 * 1024,
  timeoutMs: 30_000,
});

export const LOCAL_DEVELOPMENT_BUDGET_BYTES =
  LOCAL_DEVELOPMENT_PROBE.downloadBytes +
  LOCAL_DEVELOPMENT_PROBE.uploadBytes +
  LOCAL_DEVELOPMENT_PROBE.overheadAllowanceBytes;

export const AUTHORIZED_PROBE_DEFAULTS = Object.freeze({
  scope: 'authorized-internet' as const,
  method: 'http-authorized-v1' as const,
  adapterVersion: MEASUREMENT_ADAPTER_VERSION,
  pingPath: '/ping',
  downloadPath: '/download',
  uploadPath: '/upload',
  pingRequests: 5,
  downloadBytes: 1_000_000,
  uploadBytes: 1_000_000,
  overheadAllowanceBytes: 64 * 1024,
  timeoutMs: 45_000,
});

/** Hard cap for any single Phase 1 measurement submission (matches the shared API schema). */
export const HARD_BUDGET_CAP_BYTES = 32 * 1024 * 1024;
