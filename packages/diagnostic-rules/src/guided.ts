export type GuidedRisk = 'low' | 'medium' | 'high';
export type GuidedStatus = 'awaiting_approval' | 'approved' | 'completed' | 'recovered' | 'cancelled' | 'inconclusive';

export interface GuidedStep {
  order: number;
  instructionKey: string;
  risk: GuidedRisk;
  requiresApproval: boolean;
  recoveryKey: string;
}

export interface GuidedWorkflow {
  workflowId: string;
  version: string;
  ruleId: string;
  titleKey: string;
  confidence: 'none' | 'low' | 'medium' | 'high';
  supportingEvidenceKeys: string[];
  prerequisites: string[];
  steps: GuidedStep[];
  verificationKeys: string[];
  status: GuidedStatus;
}

export const SAFE_GUIDED_WORKFLOWS: readonly GuidedWorkflow[] = Object.freeze([
  Object.freeze<GuidedWorkflow>({
    workflowId: 'wifi-isolation-v1',
    version: '1.0.0',
    ruleId: 'WIFI-006',
    titleKey: 'guided.wifiIsolation.title',
    confidence: 'medium',
    supportingEvidenceKeys: ['measurement.loadedRttMs', 'measurement.downloadMbps', 'measurement.uploadMbps'],
    prerequisites: ['customer_authorizes_connection_test', 'no_credentials_sent_to_app'],
    steps: [
      { order: 1, instructionKey: 'guided.wifiIsolation.step1', risk: 'low', requiresApproval: true, recoveryKey: 'guided.wifiIsolation.recovery1' },
      { order: 2, instructionKey: 'guided.wifiIsolation.step2', risk: 'low', requiresApproval: true, recoveryKey: 'guided.wifiIsolation.recovery2' },
      { order: 3, instructionKey: 'guided.wifiIsolation.step3', risk: 'low', requiresApproval: true, recoveryKey: 'guided.wifiIsolation.recovery3' },
    ],
    verificationKeys: ['measurement.comparableBaseline', 'measurement.comparablePostChange'],
    status: 'awaiting_approval',
  }),
  Object.freeze<GuidedWorkflow>({
    workflowId: 'mobile-network-compare-v1',
    version: '1.0.0',
    ruleId: 'MOB-001',
    titleKey: 'guided.mobileNetworkCompare.title',
    confidence: 'medium',
    supportingEvidenceKeys: ['measurement.downloadMbps', 'measurement.loadedRttMs', 'context.networkMode'],
    prerequisites: ['customer_confirms_data_sIM', 'customer_confirms_safe_location'],
    steps: [
      { order: 1, instructionKey: 'guided.mobileNetworkCompare.step1', risk: 'low', requiresApproval: true, recoveryKey: 'guided.mobileNetworkCompare.recovery1' },
      { order: 2, instructionKey: 'guided.mobileNetworkCompare.step2', risk: 'low', requiresApproval: true, recoveryKey: 'guided.mobileNetworkCompare.recovery2' },
    ],
    verificationKeys: ['measurement.sameLocation', 'measurement.sameTimeContext', 'measurement.comparablePostChange'],
    status: 'awaiting_approval',
  }),
]);

export function getGuidedWorkflow(ruleId: string): GuidedWorkflow | null {
  return SAFE_GUIDED_WORKFLOWS.find((workflow) => workflow.ruleId === ruleId) ?? null;
}
