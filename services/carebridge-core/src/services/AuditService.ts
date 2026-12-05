import { query } from '../internal/db';
import { requireAuthUser } from '../internal/auth';
import { ActivityPulseItem, AuditLogEntry } from '../types';

interface AuditRow {
  id: number;
  user_id: string | null;
  user_name: string;
  user_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  ip_address: string | null;
  created_at: Date;
}

function formatActionTitle(action: string): string {
  switch (action) {
    case 'REFERRAL_ACCEPTED':
      return 'Referral accepted';
    case 'RESOURCE_CAPACITY_UPDATED':
      return 'Resource status synced';
    case 'EMERGENCY_REQUEST_CREATED':
      return 'New request received';
    case 'REFERRAL_INITIATED':
      return 'Referral dispatched';
    case 'REFERRAL_COMPLETED':
      return 'Patient admitted';
    case 'USER_LOGIN':
      return 'Dispatcher session active';
    case 'SYSTEM_INITIALIZATION':
      return 'Core node initialized';
    default:
      return action.replace(/_/g, ' ').toLowerCase();
  }
}

function formatActionDesc(row: AuditRow): string {
  const d = (row.details || {}) as Record<string, unknown>;
  if (row.action === 'REFERRAL_ACCEPTED') {
    return `${String(d.hospital || 'Hospital')} · ${row.entity_id || 'Ref'}`;
  }
  if (row.action === 'RESOURCE_CAPACITY_UPDATED') {
    return `${String(d.hospitalName || 'Facility')} · ${String(d.current ?? 0)} ${String(d.metric || 'beds')}`;
  }
  if (row.action === 'EMERGENCY_REQUEST_CREATED') {
    return `${String(d.service || 'Emergency')} · ${row.entity_id || 'Case'}`;
  }
  if (row.action === 'REFERRAL_INITIATED') {
    return `To: ${String(d.targetHospital || 'Facility')} (${String(d.priority || 'Normal')})`;
  }
  return `${row.user_name} (${row.user_role})`;
}

function getActionColor(action: string): string {
  if (action.includes('ACCEPTED') || action.includes('COMPLETED') || action.includes('INITIALIZATION')) return 'green';
  if (action.includes('CAPACITY') || action.includes('DISPATCHED')) return 'gold';
  return 'rose';
}

function getActionIcon(action: string): string {
  if (action.includes('ACCEPTED') || action.includes('COMPLETED')) return 'CheckCircle2';
  if (action.includes('CAPACITY')) return 'Radio';
  if (action.includes('REQUEST')) return 'FilePlus2';
  return 'ShieldCheck';
}

export class AuditService {
  static async getAuditLogs(limit: number, offset: number, search: string): Promise<AuditLogEntry[]> {
    const user = requireAuthUser();

    let sql = 'SELECT * FROM audit_logs WHERE 1=1';
    const params: unknown[] = [];

    if (search && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      sql += ` AND (LOWER(action) LIKE $${params.length} OR LOWER(user_name) LIKE $${params.length} OR LOWER(entity_type) LIKE $${params.length} OR details::text ILIKE $${params.length})`;
    }

    if (user.role === 'hospital_staff') {
      params.push(user.id);
      params.push(user.hospitalId || 'NONE');
      sql += ` AND (user_id = $${params.length - 1} OR entity_id = $${params.length} OR details->>'hospitalId' = $${params.length} OR details->>'to_hospital' LIKE '%' || $${params.length} || '%')`;
    }

    sql += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit > 0 ? limit : 50, offset >= 0 ? offset : 0);

    const result = await query<AuditRow>(sql, params);

    return result.rows.map((l) => ({
      id: l.id,
      userId: l.user_id || '',
      userName: l.user_name,
      userRole: l.user_role,
      action: l.action,
      entityType: l.entity_type,
      entityId: l.entity_id || '',
      detailsJson: JSON.stringify(l.details || {}),
      ipAddress: l.ip_address || 'graft-hypertube',
      createdAt: new Date(l.created_at).toISOString(),
      timeFormatted: new Date(l.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      dateFormatted: new Date(l.created_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
    }));
  }

  static async getAuditLogsJson(limit: number, offset: number, search: string): Promise<string> {
    const logs = await AuditService.getAuditLogs(limit, offset, search);
    return JSON.stringify(logs);
  }

  static async getActivityPulse(): Promise<ActivityPulseItem[]> {
    const result = await query<AuditRow>(
      `SELECT id, action, entity_type, entity_id, user_name, user_role, details, created_at
       FROM audit_logs
       ORDER BY created_at DESC
       LIMIT 8`
    );

    return result.rows.map((r) => ({
      id: r.id,
      title: formatActionTitle(r.action),
      description: formatActionDesc(r),
      timeLabel: new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      color: getActionColor(r.action),
      icon: getActionIcon(r.action),
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }
}
