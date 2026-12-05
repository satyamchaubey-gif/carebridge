import { query } from '../internal/db';
import { requireAuthUser } from '../internal/auth';
import { logAuditEvent } from '../internal/audit';
import { ReferralInfo } from '../types';

interface ReferralJoinRow {
  id: string;
  request_id: string;
  patient_name: string;
  service_type: string;
  urgency: string;
  patient_location: string;
  from_hospital_id: string | null;
  from_hospital_name: string | null;
  to_hospital_id: string;
  to_hospital_name: string;
  to_hospital_short: string;
  status: string;
  priority: string;
  notes: string | null;
  assigned_by_name: string | null;
  is_demo: boolean;
  created_at: Date;
}

function mapReferralRow(r: ReferralJoinRow): ReferralInfo {
  return {
    id: r.id,
    requestId: r.request_id,
    patientName: r.patient_name,
    serviceType: r.service_type,
    urgency: r.urgency,
    patientLocation: r.patient_location,
    fromHospitalId: r.from_hospital_id || '',
    fromHospitalName: r.from_hospital_name || 'Field / Community',
    toHospitalId: r.to_hospital_id,
    toHospitalName: r.to_hospital_name,
    toHospitalShort: r.to_hospital_short,
    status: r.status,
    priority: r.priority,
    notes: r.notes || '',
    assignedByName: r.assigned_by_name || 'System Dispatcher',
    isDemo: r.is_demo,
    createdAt: new Date(r.created_at).toISOString(),
    timeLabel: new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}

export class ReferralService {
  static async listReferrals(dataMode: string, status: string, hospitalId: string): Promise<ReferralInfo[]> {
    let sql = `
      SELECT ref.*,
             req.patient_name,
             req.service_type,
             req.urgency,
             req.location as patient_location,
             h_to.name as to_hospital_name,
             h_to.short_name as to_hospital_short,
             h_from.name as from_hospital_name,
             u.full_name as assigned_by_name
      FROM referrals ref
      JOIN emergency_requests req ON ref.request_id = req.id
      JOIN hospitals h_to ON ref.to_hospital_id = h_to.id
      LEFT JOIN hospitals h_from ON ref.from_hospital_id = h_from.id
      LEFT JOIN users u ON ref.assigned_by_user_id = u.id
      WHERE 1=1
    `;
    const params: unknown[] = [];

    if (dataMode === 'demo') {
      params.push(true);
      sql += ` AND ref.is_demo = $${params.length}`;
    } else if (dataMode === 'live') {
      params.push(false);
      sql += ` AND ref.is_demo = $${params.length}`;
    }

    if (status && status !== 'All') {
      params.push(status);
      sql += ` AND ref.status = $${params.length}`;
    }

    if (hospitalId && hospitalId.trim()) {
      params.push(hospitalId.trim());
      sql += ` AND (ref.to_hospital_id = $${params.length} OR ref.from_hospital_id = $${params.length})`;
    }

    sql += ' ORDER BY ref.created_at DESC';
    const result = await query<ReferralJoinRow>(sql, params);
    return result.rows.map(mapReferralRow);
  }

  static async createReferral(
    requestId: string,
    toHospitalId: string,
    fromHospitalId: string,
    priority: string,
    notes: string
  ): Promise<ReferralInfo> {
    const user = requireAuthUser(['coordinator', 'hospital_staff', 'paramedic']);

    if (!requestId || !toHospitalId) {
      throw new Error('requestId and toHospitalId are required');
    }

    const reqRes = await query<{
      id: string;
      patient_name: string;
      service_type: string;
      urgency: string;
      location: string;
      is_demo: boolean;
    }>('SELECT * FROM emergency_requests WHERE id = $1', [requestId]);
    if (reqRes.rows.length === 0) {
      throw new Error('Emergency request not found');
    }
    const patientReq = reqRes.rows[0];

    const hospRes = await query<{ id: string; name: string; short_name: string }>(
      'SELECT id, name, short_name FROM hospitals WHERE id = $1',
      [toHospitalId]
    );
    if (hospRes.rows.length === 0) {
      throw new Error('Target destination hospital not found');
    }
    const targetHosp = hospRes.rows[0];

    const refCount = await query<{ count: string }>('SELECT COUNT(*) FROM referrals');
    const referralId = `REF-${2000 + parseInt(refCount.rows[0].count, 10) + 1}`;

    const insertRes = await query<{ id: string; status: string; priority: string; notes: string; is_demo: boolean; created_at: Date }>(
      `INSERT INTO referrals (
        id, request_id, from_hospital_id, to_hospital_id, assigned_by_user_id, status, priority, notes, is_demo
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *;`,
      [
        referralId,
        requestId,
        fromHospitalId || null,
        toHospitalId,
        user.id,
        'Pending',
        priority || 'Normal',
        notes || '',
        Boolean(patientReq.is_demo),
      ]
    );

    const ref = insertRes.rows[0];

    await query(
      `UPDATE emergency_requests
       SET status = 'In coordination',
           matched_hospital_id = $1,
           updated_at = NOW()
       WHERE id = $2;`,
      [toHospitalId, requestId]
    );

    await logAuditEvent({
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: 'REFERRAL_INITIATED',
      entityType: 'REFERRAL',
      entityId: referralId,
      details: {
        requestId,
        patient: patientReq.patient_name,
        targetHospital: targetHosp.name,
        priority: priority || 'Normal',
      },
    });

    return {
      id: ref.id,
      requestId,
      patientName: patientReq.patient_name,
      serviceType: patientReq.service_type,
      urgency: patientReq.urgency,
      patientLocation: patientReq.location,
      fromHospitalId: fromHospitalId || '',
      fromHospitalName: 'Field / Community',
      toHospitalId,
      toHospitalName: targetHosp.name,
      toHospitalShort: targetHosp.short_name,
      status: ref.status,
      priority: ref.priority,
      notes: ref.notes || '',
      assignedByName: user.fullName,
      isDemo: ref.is_demo,
      createdAt: new Date(ref.created_at).toISOString(),
      timeLabel: new Date(ref.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  }

  static async advanceReferralStatus(referralId: string, status: string, notes: string): Promise<ReferralInfo> {
    const user = requireAuthUser();
    const validStatuses = ['Pending', 'Accepted', 'Declined', 'In Transit', 'Completed'];
    if (!validStatuses.includes(status)) {
      throw new Error(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
    }

    const refRes = await query<{
      id: string;
      request_id: string;
      to_hospital_id: string;
      patient_name: string;
      service_type: string;
      urgency: string;
      to_hospital_name: string;
      general_beds_available: number;
      icu_beds_available: number;
    }>(
      `SELECT r.*, req.patient_name, req.service_type, req.urgency, h.name as to_hospital_name, h.general_beds_available, h.icu_beds_available
       FROM referrals r
       JOIN emergency_requests req ON r.request_id = req.id
       JOIN hospitals h ON r.to_hospital_id = h.id
       WHERE r.id = $1`,
      [referralId]
    );

    if (refRes.rows.length === 0) {
      throw new Error('Referral not found');
    }
    const ref = refRes.rows[0];

    if (user.role === 'hospital_staff' && user.hospitalId !== ref.to_hospital_id) {
      throw new Error(
        `Hospital staff are restricted to managing referrals for their assigned facility (${user.hospitalId}). Target: ${ref.to_hospital_id}`
      );
    } else if (user.role === 'paramedic' || user.role === 'auditor') {
      throw new Error(`Role '${user.role}' cannot update referral disposition.`);
    }

    await query(
      `UPDATE referrals
       SET status = $1,
           notes = COALESCE($2, notes),
           updated_at = NOW()
       WHERE id = $3`,
      [status, notes || null, referralId]
    );

    if (status === 'Accepted') {
      const isUrgent = ref.urgency === 'Critical' || ref.service_type.includes('ICU');
      const metric = isUrgent ? 'icu' : 'beds';
      const col = isUrgent ? 'icu_beds_available' : 'general_beds_available';
      const prevVal = isUrgent ? ref.icu_beds_available : ref.general_beds_available;
      const newVal = Math.max(0, prevVal - 1);

      const remainingBeds = isUrgent ? ref.general_beds_available : newVal;
      const remainingIcu = isUrgent ? newVal : ref.icu_beds_available;
      let newHospStatus = 'Available';
      let newColor = '#9c4b60';

      if (remainingBeds === 0 && remainingIcu === 0) {
        newHospStatus = 'At capacity';
        newColor = '#77716d';
      } else if (remainingBeds <= 3 || remainingIcu <= 1) {
        newHospStatus = 'Limited';
        newColor = '#b98b55';
      }

      await query(
        `UPDATE hospitals SET ${col} = $1, status = $2, color = $3, updated_at = NOW() WHERE id = $4;`,
        [newVal, newHospStatus, newColor, ref.to_hospital_id]
      );

      await query(
        `INSERT INTO resource_logs (hospital_id, user_id, metric, delta, previous_val, new_val, reason)
         VALUES ($1, $2, $3, -1, $4, $5, $6);`,
        [ref.to_hospital_id, user.id, metric, prevVal, newVal, `Reserved for accepted referral ${ref.id} (${ref.patient_name})`]
      );

      await query(`UPDATE emergency_requests SET status = 'Referral accepted', updated_at = NOW() WHERE id = $1;`, [
        ref.request_id,
      ]);
    } else if (status === 'Completed') {
      await query(`UPDATE emergency_requests SET status = 'Admitted', updated_at = NOW() WHERE id = $1;`, [
        ref.request_id,
      ]);
    } else if (status === 'Declined') {
      await query(`UPDATE emergency_requests SET status = 'Awaiting hospital', updated_at = NOW() WHERE id = $1;`, [
        ref.request_id,
      ]);
    }

    await logAuditEvent({
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: `REFERRAL_${status.toUpperCase()}`,
      entityType: 'REFERRAL',
      entityId: referralId,
      details: {
        requestId: ref.request_id,
        patient: ref.patient_name,
        hospital: ref.to_hospital_name,
        newStatus: status,
      },
    });

    const refreshed = await query<ReferralJoinRow>(
      `SELECT ref.*,
              req.patient_name,
              req.service_type,
              req.urgency,
              req.location as patient_location,
              h_to.name as to_hospital_name,
              h_to.short_name as to_hospital_short,
              h_from.name as from_hospital_name,
              u.full_name as assigned_by_name
       FROM referrals ref
       JOIN emergency_requests req ON ref.request_id = req.id
       JOIN hospitals h_to ON ref.to_hospital_id = h_to.id
       LEFT JOIN hospitals h_from ON ref.from_hospital_id = h_from.id
       LEFT JOIN users u ON ref.assigned_by_user_id = u.id
       WHERE ref.id = $1`,
      [referralId]
    );

    return mapReferralRow(refreshed.rows[0]);
  }
}
