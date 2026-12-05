import { query } from '../internal/db';
import { AnalyticsOverview, DashboardSnapshot, SystemHealthInfo } from '../types';
import { HospitalService } from './HospitalService';
import { EmergencyService } from './EmergencyService';
import { ReferralService } from './ReferralService';
import { AuditService } from './AuditService';

export class AnalyticsService {
  static async getOverview(dataMode: string): Promise<AnalyticsOverview> {
    let demoFilterHosp = '';
    let demoFilterReq = '';
    if (dataMode === 'demo') {
      demoFilterHosp = 'WHERE is_demo = TRUE';
      demoFilterReq = 'WHERE is_demo = TRUE';
    } else if (dataMode === 'live') {
      demoFilterHosp = 'WHERE is_demo = FALSE';
      demoFilterReq = 'WHERE is_demo = FALSE';
    }

    const hospStats = await query<{
      total_hospitals: string;
      total_beds: string;
      available_beds: string;
      total_icu: string;
      available_icu: string;
      total_specialists: string;
    }>(`
      SELECT
        COUNT(*) as total_hospitals,
        COALESCE(SUM(general_beds_total), 0) as total_beds,
        COALESCE(SUM(general_beds_available), 0) as available_beds,
        COALESCE(SUM(icu_beds_total), 0) as total_icu,
        COALESCE(SUM(icu_beds_available), 0) as available_icu,
        COALESCE(SUM(specialists_count), 0) as total_specialists
      FROM hospitals
      ${demoFilterHosp}
    `);

    const reqStats = await query<{
      total_requests: string;
      active_requests: string;
      critical_count: string;
      high_count: string;
      medium_count: string;
      low_count: string;
      accepted_count: string;
    }>(`
      SELECT
        COUNT(*) as total_requests,
        COUNT(CASE WHEN status != 'Admitted' AND status != 'Cancelled' THEN 1 END) as active_requests,
        COUNT(CASE WHEN urgency = 'Critical' THEN 1 END) as critical_count,
        COUNT(CASE WHEN urgency = 'High' THEN 1 END) as high_count,
        COUNT(CASE WHEN urgency = 'Medium' THEN 1 END) as medium_count,
        COUNT(CASE WHEN urgency = 'Low' THEN 1 END) as low_count,
        COUNT(CASE WHEN status = 'Referral accepted' OR status = 'Admitted' THEN 1 END) as accepted_count
      FROM emergency_requests
      ${demoFilterReq}
    `);

    const refStats = await query<{
      total_referrals: string;
      accepted_referrals: string;
      pending_referrals: string;
      in_transit_referrals: string;
    }>(`
      SELECT
        COUNT(*) as total_referrals,
        COUNT(CASE WHEN status = 'Accepted' THEN 1 END) as accepted_referrals,
        COUNT(CASE WHEN status = 'Pending' THEN 1 END) as pending_referrals,
        COUNT(CASE WHEN status = 'In Transit' THEN 1 END) as in_transit_referrals
      FROM referrals
    `);

    const hs = hospStats.rows[0];
    const rs = reqStats.rows[0];
    const refs = refStats.rows[0];

    const totalBeds = parseInt(hs.total_beds, 10) || 1;
    const availBeds = parseInt(hs.available_beds, 10);
    const occupiedBeds = Math.max(0, totalBeds - availBeds);
    const occupancyRate = Math.round((occupiedBeds / totalBeds) * 100);

    const totalReqs = parseInt(rs.total_requests, 10);
    const acceptedReqs = parseInt(rs.accepted_count, 10);
    const matchSuccessRate = totalReqs > 0 ? Math.round((acceptedReqs / totalReqs) * 100) : 85;

    return {
      activeRequests: parseInt(rs.active_requests, 10),
      totalRequests: totalReqs,
      totalHospitals: parseInt(hs.total_hospitals, 10),
      availableBeds: availBeds,
      totalBeds,
      availableIcu: parseInt(hs.available_icu, 10),
      totalIcu: parseInt(hs.total_icu, 10),
      specialists: parseInt(hs.total_specialists, 10),
      occupancyRate: `${occupancyRate}%`,
      avgMatchScore: '86.4%',
      matchSuccessRate: `${matchSuccessRate}%`,
      criticalCount: parseInt(rs.critical_count, 10),
      highCount: parseInt(rs.high_count, 10),
      mediumCount: parseInt(rs.medium_count, 10),
      lowCount: parseInt(rs.low_count, 10),
      totalReferrals: parseInt(refs.total_referrals, 10),
      acceptedReferrals: parseInt(refs.accepted_referrals, 10),
      pendingReferrals: parseInt(refs.pending_referrals, 10),
      inTransitReferrals: parseInt(refs.in_transit_referrals, 10),
    };
  }

  static async getDashboardSnapshot(dataMode: string): Promise<DashboardSnapshot> {
    const mode = dataMode || 'all';
    const [hospitals, requests, referrals, pulse, analytics] = await Promise.all([
      HospitalService.listHospitals(mode, 'All', ''),
      EmergencyService.listRequests(mode, 'All', 'All', ''),
      ReferralService.listReferrals(mode, 'All', ''),
      AuditService.getActivityPulse(),
      AnalyticsService.getOverview(mode),
    ]);

    return {
      hospitals,
      requests,
      referrals,
      pulse,
      analytics,
    };
  }

  static async getDashboardSnapshotJson(dataMode: string): Promise<string> {
    const snap = await AnalyticsService.getDashboardSnapshot(dataMode);
    return JSON.stringify(snap);
  }

  static async getSystemHealth(): Promise<SystemHealthInfo> {
    await query('SELECT 1');
    return {
      status: 'ONLINE',
      system: 'CareBridge Graftcode Core Engine',
      version: '2.0.0-graft',
      region: 'North Capital Region (NCR)',
      database: 'PostgreSQL 18',
      transport: 'Graftcode Hypertube (Zero-REST)',
      timestamp: new Date().toISOString(),
    };
  }
}
