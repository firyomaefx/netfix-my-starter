export interface AiBudgetConfig {
  enabled: false | true;
  model: string;
  freeCompleteDiagnosticsPerDay: number;
  mobileAdvancedRequestsPerLicense: number;
  routerAdvancedRequestsPerLicense: number;
  imageAttemptsPerSession: number;
  maxInputChars: number;
  maxOutputTokens: number;
  globalDailyBudgetSen: number;
  globalMonthlyBudgetSen: number;
}

export const DEFAULT_AI_BUDGETS: Readonly<AiBudgetConfig> = Object.freeze({
  enabled: false,
  model: '@cf/aisingapore/gemma-sea-lion-v4-27b-it',
  freeCompleteDiagnosticsPerDay: 3,
  mobileAdvancedRequestsPerLicense: 20,
  routerAdvancedRequestsPerLicense: 40,
  imageAttemptsPerSession: 2,
  maxInputChars: 4000,
  maxOutputTokens: 1000,
  globalDailyBudgetSen: 200,
  globalMonthlyBudgetSen: 3000,
});

export interface AiUsageLedgerRow {
  scope: 'free-daily' | 'device-license' | 'image-session' | 'global-daily' | 'global-monthly';
  used: number;
  limit: number;
}

export function aiBudgetStatus(rows: AiUsageLedgerRow[], reserve: number):
  | { ok: true }
  | { ok: false; scope: AiUsageLedgerRow['scope']; used: number; limit: number } {
  for (const row of rows) {
    if (!Number.isSafeInteger(row.used) || !Number.isSafeInteger(row.limit) || row.used < 0 || row.limit < 0) {
      return { ok: false, scope: row.scope, used: 0, limit: 0 };
    }
    if (!Number.isSafeInteger(reserve) || reserve < 0 || row.used + reserve > row.limit) {
      return { ok: false, scope: row.scope, used: row.used, limit: row.limit };
    }
  }
  return { ok: true };
}
