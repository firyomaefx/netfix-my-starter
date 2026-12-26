import { describe, expect, it } from 'vitest';
import { getGuidedWorkflow, SAFE_GUIDED_WORKFLOWS } from '@netfix/rules';

describe('safe guided troubleshooting foundation', () => {
  it('provides only explicit, approved workflow states', () => {
    expect(SAFE_GUIDED_WORKFLOWS.length).toBe(2);
    for (const workflow of SAFE_GUIDED_WORKFLOWS) {
      expect(workflow.status).toBe('awaiting_approval');
      expect(workflow.steps.every((step) => step.requiresApproval)).toBe(true);
      expect(workflow.steps.every((step) => step.recoveryKey.length > 0)).toBe(true);
      expect(workflow.verificationKeys.length).toBeGreaterThan(0);
    }
  });

  it('returns exact rule-backed workflows and never a fabricated one', () => {
    expect(getGuidedWorkflow('WIFI-006')?.workflowId).toBe('wifi-isolation-v1');
    expect(getGuidedWorkflow('MOB-001')?.workflowId).toBe('mobile-network-compare-v1');
    expect(getGuidedWorkflow('UNKNOWN-999')).toBeNull();
  });
});
