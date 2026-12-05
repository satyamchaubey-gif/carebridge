import { query } from '../internal/db';
import { requireAuthUser } from '../internal/auth';
import { logAuditEvent } from '../internal/audit';
import { HospitalRow } from '../internal/matching';
import { HospitalInfo } from '../types';

function formatRelativeTime(date: Date | string): string {
  if (!date) return 'Just now';
  const diffSec = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHours = Math.floor(diffMin / 60);
  return `${diffHours} hr ago`;
}

export function mapHospitalRow(h: HospitalRow): HospitalInfo {
  return {
    id: h.id,
    name: h.name,
    shortName: h.short_name,
    area: h.area,
    distanceKm: Number(h.distance_km),
    distanceLabel: `${h.distance_km} km`,
    bedsAvailable: h.general_beds_available,
    bedsTotal: h.general_beds_total,
    icuAvailable: h.icu_beds_available,
    icuTotal: h.icu_beds_total,
    specialistsCount: h.specialists_count,
    status: h.status,
    color: h.color,
    coordX: Number(h.coord_x),
    coordZ: Number(h.coord_z),
    tags: h.tags || [],
    isDemo: h.is_demo,
    updatedLabel: formatRelativeTime(h.updated_at),
    updatedAt: new Date(h.updated_at).toISOString(),
  };
}

export class HospitalService {
  static async listHospitals(dataMode: string, status: string, search: string): Promise<HospitalInfo[]> {
    let sql = 'SELECT * FROM hospitals WHERE 1=1';
    const params: unknown[] = [];

    if (dataMode === 'demo') {
      params.push(true);
      sql += ` AND is_demo = $${params.length}`;
    } else if (dataMode === 'live') {
      params.push(false);
      sql += ` AND is_demo = $${params.length}`;
    }

    if (status && status !== 'All') {
      params.push(status);
      sql += ` AND status = $${params.length}`;
    }

    if (search && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      sql += ` AND (LOWER(name) LIKE $${params.length} OR LOWER(area) LIKE $${params.length} OR array_to_string(tags, ' ') ILIKE $${params.length})`;
    }

    sql += ' ORDER BY id ASC';
    const result = await query<HospitalRow>(sql, params);
    return result.rows.map(mapHospitalRow);
  }

  static async getHospitalById(hospitalId: string): Promise<HospitalInfo> {
    const result = await query<HospitalRow>('SELECT * FROM hospitals WHERE id = $1', [hospitalId]);
    if (result.rows.length === 0) {
      throw new Error('Hospital not found');
    }
    return mapHospitalRow(result.rows[0]);
  }

  static async adjustCapacity(
    hospitalId: string,
    metric: string,
    delta: number,
    reason: string
  ): Promise<HospitalInfo> {
    const user = requireAuthUser(['coordinator', 'hospital_staff']);

    if (user.role === 'hospital_staff' && user.hospitalId !== hospitalId) {
      throw new Error(
        `Hospital staff are only authorized to manage their assigned facility (${user.hospitalId}). Target: ${hospitalId}`
      );
    }

    const hospRes = await query<HospitalRow>('SELECT * FROM hospitals WHERE id = $1', [hospitalId]);
    if (hospRes.rows.length === 0) {
      throw new Error('Hospital not found');
    }
    const h = hospRes.rows[0];

    let fieldName: string;
    let prevVal: number;
    let newVal: number;

    if (metric === 'beds') {
      fieldName = 'general_beds_available';
      prevVal = h.general_beds_available;
      newVal = Math.max(0, prevVal + delta);
    } else if (metric === 'icu') {
      fieldName = 'icu_beds_available';
      prevVal = h.icu_beds_available;
      newVal = Math.max(0, prevVal + delta);
    } else if (metric === 'specialists') {
      fieldName = 'specialists_count';
      prevVal = h.specialists_count;
      newVal = Math.max(0, prevVal + delta);
    } else {
      throw new Error("Invalid metric. Must be 'beds', 'icu', or 'specialists'");
    }

    const currentBeds = metric === 'beds' ? newVal : h.general_beds_available;
    const currentIcu = metric === 'icu' ? newVal : h.icu_beds_available;
    let newStatus = 'Available';
    let newColor = '#9c4b60';

    if (currentBeds === 0 && currentIcu === 0) {
      newStatus = 'At capacity';
      newColor = '#77716d';
    } else if (currentBeds <= 3 || currentIcu <= 1) {
      newStatus = 'Limited';
      newColor = '#b98b55';
    }

    const updateRes = await query<HospitalRow>(
      `UPDATE hospitals
       SET ${fieldName} = $1,
           status = $2,
           color = $3,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *;`,
      [newVal, newStatus, newColor, hospitalId]
    );

    const updatedHosp = updateRes.rows[0];

    await query(
      `INSERT INTO resource_logs (hospital_id, user_id, metric, delta, previous_val, new_val, reason)
       VALUES ($1, $2, $3, $4, $5, $6, $7);`,
      [hospitalId, user.id, metric, newVal - prevVal, prevVal, newVal, reason || 'Routine capacity update']
    );

    await logAuditEvent({
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: 'RESOURCE_CAPACITY_UPDATED',
      entityType: 'HOSPITAL',
      entityId: hospitalId,
      details: {
        hospitalName: updatedHosp.name,
        metric,
        previous: prevVal,
        current: newVal,
        delta: newVal - prevVal,
        status: newStatus,
        reason,
      },
    });

    return {
      ...mapHospitalRow(updatedHosp),
      updatedLabel: 'Just now',
    };
  }
}
