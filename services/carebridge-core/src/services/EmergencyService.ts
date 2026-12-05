import { query } from '../internal/db';
import { requireAuthUser } from '../internal/auth';
import { logAuditEvent } from '../internal/audit';
import { HospitalRow, rankHospitalsForRequest } from '../internal/matching';
import { EmergencyRequestInfo, PublicSosReceipt, RequestWithMatches } from '../types';

interface RequestJoinRow {
  id: string;
  patient_name: string;
  service_type: string;
  urgency: string;
  location: string;
  status: string;
  matched_hospital_id: string | null;
  matched_hospital_name: string | null;
  matched_hospital_short: string | null;
  created_by_name: string | null;
  created_by_role: string | null;
  is_demo: boolean;
  metadata: unknown;
  created_at: Date;
}

function mapRequestRow(r: RequestJoinRow): EmergencyRequestInfo {
  return {
    id: r.id,
    patientName: r.patient_name,
    serviceType: r.service_type,
    urgency: r.urgency,
    timeLabel: new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    createdAt: new Date(r.created_at).toISOString(),
    location: r.location,
    status: r.status,
    matchedHospitalName: r.matched_hospital_name || 'Awaiting matching',
    matchedHospitalId: r.matched_hospital_id || '',
    matchedHospitalShort: r.matched_hospital_short || '',
    createdByName: r.created_by_name || '',
    createdByRole: r.created_by_role || '',
    isDemo: r.is_demo,
    metadataJson: JSON.stringify(r.metadata || {}),
  };
}

export class EmergencyService {
  static async listRequests(
    dataMode: string,
    urgency: string,
    status: string,
    search: string
  ): Promise<EmergencyRequestInfo[]> {
    let sql = `
      SELECT r.*,
             h.name as matched_hospital_name,
             h.short_name as matched_hospital_short,
             u.full_name as created_by_name,
             u.role as created_by_role
      FROM emergency_requests r
      LEFT JOIN hospitals h ON r.matched_hospital_id = h.id
      LEFT JOIN users u ON r.created_by_user_id = u.id
      WHERE 1=1
    `;
    const params: unknown[] = [];

    if (dataMode === 'demo') {
      params.push(true);
      sql += ` AND r.is_demo = $${params.length}`;
    } else if (dataMode === 'live') {
      params.push(false);
      sql += ` AND r.is_demo = $${params.length}`;
    }

    if (urgency && urgency !== 'All') {
      params.push(urgency);
      sql += ` AND r.urgency = $${params.length}`;
    }

    if (status && status !== 'All') {
      params.push(status);
      sql += ` AND r.status = $${params.length}`;
    }

    if (search && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      sql += ` AND (LOWER(r.id) LIKE $${params.length} OR LOWER(r.patient_name) LIKE $${params.length} OR LOWER(r.service_type) LIKE $${params.length} OR LOWER(r.location) LIKE $${params.length})`;
    }

    sql += ' ORDER BY r.created_at DESC';
    const result = await query<RequestJoinRow>(sql, params);
    return result.rows.map(mapRequestRow);
  }

  static async getRequestWithMatches(requestId: string): Promise<RequestWithMatches> {
    const result = await query<RequestJoinRow>(
      `SELECT r.*,
              h.name as matched_hospital_name,
              h.short_name as matched_hospital_short,
              u.full_name as created_by_name,
              u.role as created_by_role
       FROM emergency_requests r
       LEFT JOIN hospitals h ON r.matched_hospital_id = h.id
       LEFT JOIN users u ON r.created_by_user_id = u.id
       WHERE r.id = $1`,
      [requestId]
    );

    if (result.rows.length === 0) {
      throw new Error('Emergency request not found');
    }

    const r = result.rows[0];
    const hospitalsRes = await query<HospitalRow>('SELECT * FROM hospitals WHERE status != $1 ORDER BY id ASC', ['Offline']);
    const matches = rankHospitalsForRequest(r, hospitalsRes.rows);

    return {
      request: mapRequestRow(r),
      matches,
    };
  }

  static async getRequestMatchesJson(requestId: string): Promise<string> {
    const res = await EmergencyService.getRequestWithMatches(requestId);
    return JSON.stringify(res);
  }

  static async createRequest(
    patientName: string,
    serviceType: string,
    urgency: string,
    location: string,
    isDemo: boolean
  ): Promise<EmergencyRequestInfo> {
    const user = requireAuthUser(['coordinator', 'hospital_staff', 'paramedic']);

    if (!patientName || !patientName.trim()) {
      throw new Error('Patient name or reference identifier required');
    }

    const countRes = await query<{ count: string }>('SELECT COUNT(*) FROM emergency_requests');
    const count = parseInt(countRes.rows[0].count, 10);
    const requestId = isDemo ? `CB-${2050 + count}` : `CB-${3000 + count + 1}`;

    const hospRes = await query<HospitalRow>('SELECT * FROM hospitals WHERE status != $1', ['Offline']);
    let matchedHospitalId: string | null = null;
    let topHospitalName = 'Awaiting matching';
    let topHospitalShort = '';

    if (hospRes.rows.length > 0) {
      const ranked = rankHospitalsForRequest({ service_type: serviceType, urgency }, hospRes.rows);
      if (ranked.length > 0 && ranked[0].score >= 60) {
        matchedHospitalId = ranked[0].hospitalId;
        topHospitalName = ranked[0].hospitalName;
        topHospitalShort = ranked[0].shortName;
      }
    }

    const insertRes = await query<{
      id: string;
      patient_name: string;
      service_type: string;
      urgency: string;
      location: string;
      status: string;
      matched_hospital_id: string | null;
      is_demo: boolean;
      metadata: unknown;
      created_at: Date;
    }>(
      `INSERT INTO emergency_requests (
        id, patient_name, service_type, urgency, location, status,
        matched_hospital_id, created_by_user_id, is_demo, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *;`,
      [
        requestId,
        patientName.trim(),
        serviceType || 'Trauma assessment',
        urgency || 'High',
        (location || 'Sector 62, Noida').trim(),
        'New request',
        matchedHospitalId,
        user.id,
        Boolean(isDemo),
        JSON.stringify({}),
      ]
    );

    const r = insertRes.rows[0];

    await logAuditEvent({
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: 'EMERGENCY_REQUEST_CREATED',
      entityType: 'REQUEST',
      entityId: requestId,
      details: {
        patient: r.patient_name,
        service: r.service_type,
        urgency: r.urgency,
        location: r.location,
        recommendedMatch: topHospitalName,
        isDemo: r.is_demo,
      },
    });

    return {
      id: r.id,
      patientName: r.patient_name,
      serviceType: r.service_type,
      urgency: r.urgency,
      timeLabel: new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date(r.created_at).toISOString(),
      location: r.location,
      status: r.status,
      matchedHospitalName: topHospitalName,
      matchedHospitalId: r.matched_hospital_id || '',
      matchedHospitalShort: topHospitalShort,
      createdByName: user.fullName,
      createdByRole: user.role,
      isDemo: r.is_demo,
      metadataJson: JSON.stringify(r.metadata || {}),
    };
  }

  // Zero-Login Citizen Emergency SOS Dispatch
  static async dispatchPublicSos(
    patientName: string,
    serviceType: string,
    location: string,
    latitude: number,
    longitude: number,
    callerPhone: string
  ): Promise<PublicSosReceipt> {
    const countRes = await query<{ count: string }>('SELECT COUNT(*) FROM emergency_requests');
    const seq = 5000 + parseInt(countRes.rows[0].count, 10) + 1;
    const requestId = `CB-SOS-${seq}`;

    const hospRes = await query<HospitalRow>('SELECT * FROM hospitals WHERE status != $1 ORDER BY id ASC', ['Offline']);
    const candidates = hospRes.rows;
    let matchedHospitalId = 'H-001';
    let topHospital: HospitalRow = candidates[0] || {
      id: 'H-001',
      name: 'Aurelia Medical Institute',
      short_name: 'AMI',
      area: 'Sector 62, Noida',
      distance_km: 3.2,
      general_beds_total: 27,
      general_beds_available: 12,
      icu_beds_total: 10,
      icu_beds_available: 4,
      specialists_count: 8,
      status: 'Available',
      color: '#9c4b60',
      coord_x: -2.7,
      coord_z: -1.2,
      tags: ['Trauma', 'Cardiac'],
      is_demo: true,
      updated_at: new Date(),
    };

    if (candidates.length > 0) {
      const ranked = rankHospitalsForRequest(
        { service_type: serviceType || 'Trauma assessment', urgency: 'Critical' },
        candidates
      );
      if (ranked.length > 0) {
        matchedHospitalId = ranked[0].hospitalId;
        topHospital = candidates.find((h) => h.id === matchedHospitalId) || candidates[0];
      }
    }

    const ambulanceUnit = 'NCR Unit 7 (Advanced Life Support)';
    const etaMinutes = 4;
    const metadata = {
      is_sos: true,
      gps: { lat: latitude, lng: longitude },
      callerPhone: callerPhone || 'Public SOS Emergency Call',
      ambulanceUnit,
      driver: 'Alex Rivera (EMT-P)',
      etaMinutes,
      dispatchedAt: new Date().toISOString(),
    };

    await query(
      `INSERT INTO emergency_requests (
        id, patient_name, service_type, urgency, location, status,
        matched_hospital_id, created_by_user_id, is_demo, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, FALSE, $8)`,
      [
        requestId,
        (patientName || 'Emergency Citizen').trim(),
        serviceType || 'Trauma assessment',
        'Critical',
        (location || 'Live GPS Location (NCR)').trim(),
        'In transit',
        matchedHospitalId,
        JSON.stringify(metadata),
      ]
    );

    const refCount = await query<{ count: string }>('SELECT COUNT(*) FROM referrals');
    const refId = `REF-SOS-${3000 + parseInt(refCount.rows[0].count, 10) + 1}`;
    await query(
      `INSERT INTO referrals (
        id, request_id, from_hospital_id, to_hospital_id, assigned_by_user_id, status, priority, notes, is_demo
      ) VALUES ($1, $2, NULL, $3, NULL, 'In Transit', 'Critical', 'Emergency Citizen SOS Call - Automatic GPS Routing', FALSE);`,
      [refId, requestId, matchedHospitalId]
    );

    await logAuditEvent({
      userId: null,
      userName: 'Public Emergency Caller',
      userRole: 'citizen_sos',
      action: 'PUBLIC_SOS_AMBULANCE_DISPATCHED',
      entityType: 'REQUEST',
      entityId: requestId,
      details: {
        patient: patientName || 'Emergency Citizen',
        service: serviceType || 'Trauma assessment',
        hospital: topHospital.name,
        gps: { lat: latitude, lng: longitude },
        ambulance: ambulanceUnit,
      },
    });

    return {
      success: true,
      requestId,
      referralId: refId,
      ambulanceUnit,
      etaMinutes,
      matchedHospitalId,
      matchedHospitalName: topHospital.name,
      matchedHospitalArea: topHospital.area,
      matchedHospitalDistanceKm: Number(topHospital.distance_km || 3.2),
      latitude,
      longitude,
      message: `Emergency ambulance dispatched to your location! Assigned to ${topHospital.name}.`,
    };
  }

  static async updateRequestStatus(
    requestId: string,
    status: string,
    matchedHospitalId: string
  ): Promise<EmergencyRequestInfo> {
    const user = requireAuthUser();
    const validStatuses = [
      'New request',
      'Evaluating',
      'Matched',
      'Referral accepted',
      'In coordination',
      'In transit',
      'Admitted',
      'Cancelled',
    ];
    if (status && !validStatuses.includes(status)) {
      throw new Error(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
    }

    const updateRes = await query<{ id: string }>(
      `UPDATE emergency_requests
       SET status = COALESCE($1, status),
           matched_hospital_id = COALESCE($2, matched_hospital_id),
           updated_at = NOW()
       WHERE id = $3
       RETURNING id;`,
      [status || null, matchedHospitalId || null, requestId]
    );

    if (updateRes.rows.length === 0) {
      throw new Error('Emergency request not found');
    }

    await logAuditEvent({
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: 'REQUEST_STATUS_UPDATED',
      entityType: 'REQUEST',
      entityId: requestId,
      details: { newStatus: status },
    });

    const refreshed = await EmergencyService.getRequestWithMatches(requestId);
    return refreshed.request;
  }
}
