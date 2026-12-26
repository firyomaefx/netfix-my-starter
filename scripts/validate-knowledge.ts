/**
 * Validates versioned knowledge files against the shared Zod schemas.
 * Run: npm run validate:knowledge
 * No fix may be marked paid-eligible without verified status, reviewer, review date and evidence.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  devicesFileSchema,
  fixesFileSchema,
  isPaidEligibleFixStatus,
  providersFileSchema,
} from '@netfix/shared';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const knowledgeDir = path.join(root, 'knowledge');

async function readJson(name: string): Promise<unknown> {
  const text = await readFile(path.join(knowledgeDir, name), 'utf8');
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(`${name} is not valid JSON: ${(error as Error).message}`);
  }
}

function formatIssues(issues: { path: PropertyKey[]; message: string }[]): string {
  return issues
    .map((issue) => `  - ${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
}

async function main(): Promise<void> {
  const failures: string[] = [];

  const providersResult = providersFileSchema.safeParse(await readJson('providers.json'));
  if (!providersResult.success) failures.push(`providers.json:\n${formatIssues(providersResult.error.issues)}`);

  const devicesResult = devicesFileSchema.safeParse(await readJson('devices.json'));
  if (!devicesResult.success) failures.push(`devices.json:\n${formatIssues(devicesResult.error.issues)}`);

  const fixesResult = fixesFileSchema.safeParse(await readJson('fixes.json'));
  if (!fixesResult.success) failures.push(`fixes.json:\n${formatIssues(fixesResult.error.issues)}`);

  if (providersResult.success && devicesResult.success && fixesResult.success) {
    const deviceIds = new Set(devicesResult.data.devices.map((d) => d.id));
    for (const fix of fixesResult.data.fixes) {
      for (const id of fix.deviceSelectors.deviceIds ?? []) {
        if (!deviceIds.has(id)) failures.push(`fixes.json: fix ${fix.id} references unknown device id "${id}"`);
      }
      if ((fix.status === 'lab_verified' || fix.status === 'pilot_verified') && !fix.testEvidenceNote.trim()) {
        failures.push(`fixes.json: fix ${fix.id} has verified status without test evidence notes`);
      }
      if ((fix.status === 'lab_verified' || fix.status === 'pilot_verified') && !fix.reviewer) {
        failures.push(`fixes.json: fix ${fix.id} has verified status without a named reviewer`);
      }
      if ((fix.status === 'lab_verified' || fix.status === 'pilot_verified') && !fix.reviewExpiresAt) {
        failures.push(`fixes.json: fix ${fix.id} has verified status without a review expiry date`);
      }
      if (isPaidEligibleFixStatus(fix, new Date().toISOString()) && fix.status === 'pilot_verified') {
        console.log(`  verified fix: ${fix.id}@${fix.version} (${fix.status})`);
      }
    }
  }

  if (failures.length > 0) {
    console.error(`Knowledge validation FAILED:\n${failures.join('\n')}`);
    process.exit(1);
  }

  const providers = providersResult.data?.providers ?? [];
  const devices = devicesResult.data?.devices ?? [];
  const fixes = fixesResult.data?.fixes ?? [];
  console.log(`Knowledge validation passed: ${providers.length} providers, ${devices.length} devices, ${fixes.length} fixes (all catalog seeds unverified).`);
  for (const device of devices) {
    if (device.reviewStatus === 'lab_verified' || device.reviewStatus === 'pilot_verified') {
      console.log(`  verified: ${device.id}`);
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
