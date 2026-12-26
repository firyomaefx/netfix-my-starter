export type AdminRole = 'owner' | 'administrator' | 'support' | 'knowledge_reviewer' | 'refund_reviewer' | 'financial_viewer';
export type AdminAction =
  | 'view_customers' | 'view_devices' | 'view_payments' | 'view_finance'
  | 'manage_devices' | 'manage_knowledge' | 'review_refunds' | 'disburse_refunds'
  | 'manage_settings' | 'manage_users' | 'export_data';

const ROLE_ACTIONS: Record<AdminRole, readonly AdminAction[]> = {
  owner: ['view_customers','view_devices','view_payments','view_finance','manage_devices','manage_knowledge','review_refunds','disburse_refunds','manage_settings','manage_users','export_data'],
  administrator: ['view_customers','view_devices','view_payments','view_finance','manage_devices','manage_knowledge','review_refunds','manage_users','export_data'],
  support: ['view_customers','view_devices','view_payments','manage_devices','export_data'],
  knowledge_reviewer: ['manage_knowledge','view_devices'],
  refund_reviewer: ['view_customers','view_devices','view_payments','review_refunds'],
  financial_viewer: ['view_payments','view_finance','export_data'],
};

export function adminCan(role: AdminRole, action: AdminAction): boolean {
  return ROLE_ACTIONS[role].includes(action);
}

export function requireAdminRole(role: AdminRole | null, action: AdminAction): boolean {
  return role !== null && adminCan(role, action);
}
