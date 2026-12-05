import { query } from './db';

export async function logAuditEvent(params: {
  userId?: string | null;
  userName?: string;
  userRole?: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  try {
    await query(
      `INSERT INTO audit_logs (user_id, user_name, user_role, action, entity_type, entity_id, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        params.userId ?? null,
        params.userName ?? 'System',
        params.userRole ?? 'system',
        params.action,
        params.entityType,
        params.entityId ?? null,
        JSON.stringify(params.details ?? {}),
        params.ipAddress ?? 'graft-hypertube',
      ]
    );
  } catch (err) {
    console.error('[AUDIT] Failed to record audit log:', err);
  }
}
