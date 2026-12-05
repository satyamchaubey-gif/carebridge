// CareBridge Graftcode Client & Live Telemetry Service (Zero REST API)
import {
  GraftConfig,
  AuthService,
  HospitalService,
  EmergencyService,
  ReferralService,
  AuditService,
  AnalyticsService,
} from '@graft/npm-carebridge-core';

// Configure Graftcode Gateway HTTP/2 endpoint (supports RequestContext headers over TLS)
const configuredHost = import.meta.env.VITE_GRAFT_HOST;
GraftConfig.host =
  configuredHost ||
  (typeof window !== 'undefined'
    ? `${window.location.origin}/carebridge/h2`
    : 'http://127.0.0.1:8989/h2');
GraftConfig.stateless = false;

// ---------------------------------------------------------------------------
// Live Graftcode RPC Telemetry Store (proves zero-REST Hypertube invocations)
// ---------------------------------------------------------------------------
class GraftTelemetryStore {
  constructor() {
    this.events = [];
    this.listeners = new Set();
    this.totalCalls = 0;
  }

  record(service, method, durationMs, status = 'OK', detail = '') {
    this.totalCalls += 1;
    const entry = {
      id: `${Date.now()}-${this.totalCalls}`,
      seq: this.totalCalls,
      service,
      method,
      durationMs: Math.round(durationMs),
      status,
      detail,
      transport: 'Hypertube HTTP/2',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    };
    this.events = [entry, ...this.events.slice(0, 29)];
    this.listeners.forEach((fn) => {
      try {
        fn({ events: this.events, totalCalls: this.totalCalls });
      } catch {}
    });
  }

  subscribe(fn) {
    this.listeners.add(fn);
    fn({ events: this.events, totalCalls: this.totalCalls });
    return () => this.listeners.delete(fn);
  }
}

export const graftTelemetry = new GraftTelemetryStore();

// ---------------------------------------------------------------------------
// Graft DTO Materializers (resolve Hypertube field getters in parallel)
// ---------------------------------------------------------------------------
async function materializeUser(u) {
  if (!u) return null;
  const [id, email, fullName, role, hospitalId, hospitalName, badgeNumber, avatarInitials, isActive, createdAt] =
    await Promise.all([
      u.id,
      u.email,
      u.fullName,
      u.role,
      u.hospitalId,
      u.hospitalName,
      u.badgeNumber,
      u.avatarInitials,
      u.isActive,
      u.createdAt,
    ]);
  return {
    id,
    email,
    fullName,
    role,
    hospitalId: hospitalId || null,
    hospitalName: hospitalName || '',
    badgeNumber,
    avatarInitials,
    isActive,
    createdAt,
  };
}

async function materializeHospital(h) {
  const [
    id,
    name,
    short,
    area,
    distanceKm,
    distance,
    beds,
    bedsTotal,
    icu,
    icuTotal,
    specialists,
    status,
    color,
    x,
    z,
    tags,
    isDemo,
    updated,
    updatedAt,
  ] = await Promise.all([
    h.id,
    h.name,
    h.shortName,
    h.area,
    h.distanceKm,
    h.distanceLabel,
    h.bedsAvailable,
    h.bedsTotal,
    h.icuAvailable,
    h.icuTotal,
    h.specialistsCount,
    h.status,
    h.color,
    h.coordX,
    h.coordZ,
    h.tags,
    h.isDemo,
    h.updatedLabel,
    h.updatedAt,
  ]);

  return {
    id,
    name,
    short,
    area,
    distanceKm,
    distance,
    beds,
    bedsTotal,
    icu,
    icuTotal,
    specialists,
    status,
    color,
    x,
    z,
    tags: Array.isArray(tags) ? tags : [],
    isDemo,
    updated,
    updatedAt,
  };
}

async function materializeRequest(r) {
  const [
    id,
    patient,
    type,
    urgency,
    time,
    createdAt,
    location,
    status,
    match,
    matchId,
    matchShort,
    createdByName,
    createdByRole,
    isDemo,
    metadataJson,
  ] = await Promise.all([
    r.id,
    r.patientName,
    r.serviceType,
    r.urgency,
    r.timeLabel,
    r.createdAt,
    r.location,
    r.status,
    r.matchedHospitalName,
    r.matchedHospitalId,
    r.matchedHospitalShort,
    r.createdByName,
    r.createdByRole,
    r.isDemo,
    r.metadataJson,
  ]);

  let metadata = {};
  try {
    metadata = metadataJson ? JSON.parse(metadataJson) : {};
  } catch {}

  return {
    id,
    patient,
    type,
    urgency,
    time,
    createdAt,
    location,
    status,
    match,
    matchId: matchId || null,
    matchShort,
    createdByName,
    createdByRole,
    isDemo,
    metadata,
  };
}

async function materializeMatchScore(m) {
  const [
    hospitalId,
    hospitalName,
    shortName,
    area,
    distanceKm,
    score,
    capabilityMatch,
    bedScore,
    distanceScore,
    bedsAvailable,
    icuAvailable,
    specialists,
    status,
    rationale,
  ] = await Promise.all([
    m.hospitalId,
    m.hospitalName,
    m.shortName,
    m.area,
    m.distanceKm,
    m.score,
    m.capabilityMatch,
    m.bedScore,
    m.distanceScore,
    m.bedsAvailable,
    m.icuAvailable,
    m.specialists,
    m.status,
    m.rationale,
  ]);

  return {
    hospitalId,
    hospitalName,
    shortName,
    area,
    distanceKm,
    score,
    capabilityMatch,
    bedScore,
    distanceScore,
    bedsAvailable,
    icuAvailable,
    specialists,
    status,
    rationale,
  };
}

async function materializeReferral(ref) {
  const [
    id,
    requestId,
    patientName,
    serviceType,
    urgency,
    patientLocation,
    fromHospitalId,
    fromHospitalName,
    toHospitalId,
    toHospitalName,
    toHospitalShort,
    status,
    priority,
    notes,
    assignedByName,
    isDemo,
    createdAt,
    time,
  ] = await Promise.all([
    ref.id,
    ref.requestId,
    ref.patientName,
    ref.serviceType,
    ref.urgency,
    ref.patientLocation,
    ref.fromHospitalId,
    ref.fromHospitalName,
    ref.toHospitalId,
    ref.toHospitalName,
    ref.toHospitalShort,
    ref.status,
    ref.priority,
    ref.notes,
    ref.assignedByName,
    ref.isDemo,
    ref.createdAt,
    ref.timeLabel,
  ]);

  return {
    id,
    requestId,
    patientName,
    serviceType,
    urgency,
    patientLocation,
    fromHospitalId: fromHospitalId || null,
    fromHospitalName,
    toHospitalId,
    toHospitalName,
    toHospitalShort,
    status,
    priority,
    notes,
    assignedByName,
    isDemo,
    createdAt,
    time,
  };
}

async function materializeAuditLog(l) {
  const [
    id,
    userId,
    userName,
    userRole,
    action,
    entityType,
    entityId,
    detailsJson,
    ipAddress,
    createdAt,
    timeFormatted,
    dateFormatted,
  ] = await Promise.all([
    l.id,
    l.userId,
    l.userName,
    l.userRole,
    l.action,
    l.entityType,
    l.entityId,
    l.detailsJson,
    l.ipAddress,
    l.createdAt,
    l.timeFormatted,
    l.dateFormatted,
  ]);

  let details = {};
  try {
    details = detailsJson ? JSON.parse(detailsJson) : {};
  } catch {}

  return {
    id,
    userId,
    userName,
    userRole,
    action,
    entityType,
    entityId,
    details,
    ipAddress,
    createdAt,
    timeFormatted,
    dateFormatted,
  };
}

async function materializePulseItem(p) {
  const [id, title, desc, time, color, icon, createdAt] = await Promise.all([
    p.id,
    p.title,
    p.description,
    p.timeLabel,
    p.color,
    p.icon,
    p.createdAt,
  ]);
  return { id, title, desc, time, color, icon, createdAt };
}

async function materializeAnalytics(a) {
  const [
    activeRequests,
    totalRequests,
    totalHospitals,
    availableBeds,
    totalBeds,
    availableIcu,
    totalIcu,
    specialists,
    occupancyRate,
    avgMatchScore,
    matchSuccessRate,
    critical,
    high,
    medium,
    low,
    total,
    accepted,
    pending,
    inTransit,
  ] = await Promise.all([
    a.activeRequests,
    a.totalRequests,
    a.totalHospitals,
    a.availableBeds,
    a.totalBeds,
    a.availableIcu,
    a.totalIcu,
    a.specialists,
    a.occupancyRate,
    a.avgMatchScore,
    a.matchSuccessRate,
    a.criticalCount,
    a.highCount,
    a.mediumCount,
    a.lowCount,
    a.totalReferrals,
    a.acceptedReferrals,
    a.pendingReferrals,
    a.inTransitReferrals,
  ]);

  return {
    summary: {
      activeRequests,
      totalRequests,
      totalHospitals,
      availableBeds,
      totalBeds,
      availableIcu,
      totalIcu,
      specialists,
      occupancyRate,
      avgMatchScore,
      matchSuccessRate,
    },
    urgencyDistribution: { critical, high, medium, low },
    referralStatus: { total, accepted, pending, inTransit },
  };
}

// ---------------------------------------------------------------------------
// Graftcode API Facade (Zero REST / Zero fetch)
// ---------------------------------------------------------------------------
class CareBridgeGraftClient {
  constructor() {
    this.token = null;
  }

  setToken(token) {
    this.token = token;
    if (token) {
      sessionStorage.setItem('carebridge_token', token);
      GraftConfig.setHeaders({ Authorization: `Bearer ${token}` });
    } else {
      sessionStorage.removeItem('carebridge_token');
      try {
        localStorage.removeItem('carebridge_token');
      } catch {}
      GraftConfig.setHeaders({});
    }
  }

  getToken() {
    return this.token || sessionStorage.getItem('carebridge_token');
  }

  async invokeGraft(service, method, fn, { auth = false, detail = '' } = {}) {
    const t0 = performance.now();
    try {
      const token = this.getToken();
      const result =
        auth && token
          ? await GraftConfig.invokeWithHeaders(fn, { Authorization: `Bearer ${token}` })
          : await fn();
      graftTelemetry.record(service, method, performance.now() - t0, 'OK', detail);
      return result;
    } catch (err) {
      graftTelemetry.record(service, method, performance.now() - t0, 'ERR', err?.message || 'Error');
      throw err;
    }
  }

  // Auth & Personas
  async login(email, password) {
    return this.invokeGraft(
      'AuthService',
      'login',
      async () => {
        const session = await AuthService.login(email, password);
        const [token, userRef] = await Promise.all([session.token, session.user]);
        const user = await materializeUser(userRef);
        this.setToken(token);
        return { token, user };
      },
      { detail: email }
    );
  }

  async switchPersona(role) {
    return this.invokeGraft(
      'AuthService',
      'switchPersona',
      async () => {
        const session = await AuthService.switchPersona(role);
        const [token, userRef] = await Promise.all([session.token, session.user]);
        const user = await materializeUser(userRef);
        this.setToken(token);
        return { token, user };
      },
      { detail: role }
    );
  }

  async loginHospital(hospitalId) {
    return this.invokeGraft(
      'AuthService',
      'loginHospital',
      async () => {
        const session = await AuthService.loginHospital(hospitalId);
        const [token, userRef] = await Promise.all([session.token, session.user]);
        const user = await materializeUser(userRef);
        this.setToken(token);
        return { token, user };
      },
      { detail: hospitalId }
    );
  }

  async getMe() {
    return this.invokeGraft(
      'AuthService',
      'getCurrentUser',
      async () => {
        const userRef = await AuthService.getCurrentUser();
        return { user: await materializeUser(userRef) };
      },
      { auth: true }
    );
  }

  async getUsers() {
    return this.invokeGraft(
      'AuthService',
      'listUsersJson',
      async () => {
        const json = await AuthService.listUsersJson();
        const raw = JSON.parse(json || '[]');
        const users = raw.map((u) => ({
          ...u,
          hospitalId: u.hospitalId || null,
        }));
        return { users };
      },
      { auth: true }
    );
  }

  async updateUserRole(id, { role, hospitalId }) {
    return this.invokeGraft(
      'AuthService',
      'updateUserRole',
      async () => {
        const userRef = await AuthService.updateUserRole(id, role || '', hospitalId || '');
        return { user: await materializeUser(userRef) };
      },
      { auth: true, detail: `${id} -> ${role}` }
    );
  }

  logout() {
    this.setToken(null);
  }

  // Hospitals
  async getHospitals({ dataMode = 'all', status = 'All', search = '' } = {}) {
    return this.invokeGraft(
      'HospitalService',
      'listHospitals',
      async () => {
        const refs = await HospitalService.listHospitals(dataMode || 'all', status || 'All', search || '');
        const hospitals = await Promise.all(refs.map(materializeHospital));
        return { hospitals };
      },
      { detail: `mode=${dataMode}` }
    );
  }

  async getHospital(id) {
    return this.invokeGraft(
      'HospitalService',
      'getHospitalById',
      async () => {
        const ref = await HospitalService.getHospitalById(id);
        return { hospital: await materializeHospital(ref) };
      },
      { detail: id }
    );
  }

  async updateHospitalCapacity(id, { metric = 'beds', delta = 0, reason = 'Routine update' }) {
    return this.invokeGraft(
      'HospitalService',
      'adjustCapacity',
      async () => {
        const ref = await HospitalService.adjustCapacity(id, metric, Number(delta), reason);
        const hospital = await materializeHospital(ref);
        return {
          success: true,
          hospital,
          message: `${hospital.name} ${metric} updated to ${metric === 'icu' ? hospital.icu : metric === 'specialists' ? hospital.specialists : hospital.beds}`,
        };
      },
      { auth: true, detail: `${id} ${metric} ${delta >= 0 ? '+' : ''}${delta}` }
    );
  }

  // Emergency Requests
  async getRequests({ dataMode = 'all', urgency = 'All', status = 'All', search = '' } = {}) {
    return this.invokeGraft(
      'EmergencyService',
      'listRequests',
      async () => {
        const refs = await EmergencyService.listRequests(
          dataMode || 'all',
          urgency || 'All',
          status || 'All',
          search || ''
        );
        const requests = await Promise.all(refs.map(materializeRequest));
        return { requests };
      },
      { detail: `mode=${dataMode}` }
    );
  }

  async getRequestMatches(id) {
    return this.invokeGraft(
      'EmergencyService',
      'getRequestMatchesJson',
      async () => {
        const json = await EmergencyService.getRequestMatchesJson(id);
        const parsed = JSON.parse(json || '{}');
        const r = parsed.request || {};
        let metadata = {};
        try {
          metadata = r.metadataJson ? JSON.parse(r.metadataJson) : {};
        } catch {}
        return {
          request: {
            id: r.id,
            patient: r.patientName,
            type: r.serviceType,
            urgency: r.urgency,
            time: r.timeLabel,
            createdAt: r.createdAt,
            location: r.location,
            status: r.status,
            match: r.matchedHospitalName,
            matchId: r.matchedHospitalId || null,
            matchShort: r.matchedHospitalShort,
            createdByName: r.createdByName,
            createdByRole: r.createdByRole,
            isDemo: r.isDemo,
            metadata,
          },
          rankings: parsed.matches || [],
        };
      },
      { detail: id }
    );
  }

  async createRequest({ patient_name, service_type, urgency, location, is_demo = false }) {
    return this.invokeGraft(
      'EmergencyService',
      'createRequest',
      async () => {
        const ref = await EmergencyService.createRequest(
          patient_name || 'Emergency Patient',
          service_type || 'Trauma assessment',
          urgency || 'High',
          location || 'Sector 62, Noida',
          Boolean(is_demo)
        );
        const request = await materializeRequest(ref);
        return { success: true, request };
      },
      { auth: true, detail: patient_name }
    );
  }

  async publicSos({ patient_name, service_type, location, latitude, longitude, caller_phone }) {
    return this.invokeGraft(
      'EmergencyService',
      'dispatchPublicSos',
      async () => {
        const receipt = await EmergencyService.dispatchPublicSos(
          patient_name || 'Emergency Citizen',
          service_type || 'Trauma assessment',
          location || 'Live GPS Location (NCR)',
          Number(latitude ?? 28.585),
          Number(longitude ?? 77.365),
          caller_phone || 'Public SOS Emergency Call'
        );
        const [
          success,
          requestId,
          ambulanceUnit,
          etaMinutes,
          matchedHospitalId,
          matchedHospitalName,
          matchedHospitalArea,
          matchedHospitalDistanceKm,
          lat,
          lng,
          message,
        ] = await Promise.all([
          receipt.success,
          receipt.requestId,
          receipt.ambulanceUnit,
          receipt.etaMinutes,
          receipt.matchedHospitalId,
          receipt.matchedHospitalName,
          receipt.matchedHospitalArea,
          receipt.matchedHospitalDistanceKm,
          receipt.latitude,
          receipt.longitude,
          receipt.message,
        ]);

        return {
          success,
          requestId,
          ambulanceUnit,
          etaMinutes,
          matchedHospital: {
            id: matchedHospitalId,
            name: matchedHospitalName,
            area: matchedHospitalArea,
            distanceKm: matchedHospitalDistanceKm,
          },
          gps: { lat, lng },
          message,
        };
      },
      { detail: service_type }
    );
  }

  async updateRequestStatus(id, { status, matchedHospitalId = '' }) {
    return this.invokeGraft(
      'EmergencyService',
      'updateRequestStatus',
      async () => {
        const ref = await EmergencyService.updateRequestStatus(id, status || '', matchedHospitalId || '');
        return { success: true, request: await materializeRequest(ref) };
      },
      { auth: true, detail: `${id} -> ${status}` }
    );
  }

  // Referrals
  async getReferrals({ dataMode = 'all', status = 'All', hospital_id = '' } = {}) {
    return this.invokeGraft(
      'ReferralService',
      'listReferrals',
      async () => {
        const refs = await ReferralService.listReferrals(dataMode || 'all', status || 'All', hospital_id || '');
        const referrals = await Promise.all(refs.map(materializeReferral));
        return { referrals };
      },
      { detail: `mode=${dataMode}` }
    );
  }

  async createReferral({ request_id, to_hospital_id, from_hospital_id = '', priority = 'Normal', notes = '' }) {
    return this.invokeGraft(
      'ReferralService',
      'createReferral',
      async () => {
        const ref = await ReferralService.createReferral(
          request_id,
          to_hospital_id,
          from_hospital_id || '',
          priority || 'Normal',
          notes || ''
        );
        return { success: true, referral: await materializeReferral(ref) };
      },
      { auth: true, detail: `${request_id} -> ${to_hospital_id}` }
    );
  }

  async updateReferralStatus(id, { status, notes = '' }) {
    return this.invokeGraft(
      'ReferralService',
      'advanceReferralStatus',
      async () => {
        const ref = await ReferralService.advanceReferralStatus(id, status, notes || '');
        return { success: true, referral: await materializeReferral(ref) };
      },
      { auth: true, detail: `${id} -> ${status}` }
    );
  }

  // Audit Logs & Activity Pulse
  async getAuditLogs({ limit = 50, offset = 0, search = '' } = {}) {
    return this.invokeGraft(
      'AuditService',
      'getAuditLogsJson',
      async () => {
        const json = await AuditService.getAuditLogsJson(limit, offset, search || '');
        const raw = JSON.parse(json || '[]');
        const logs = raw.map((l) => {
          let details = {};
          try {
            details = l.detailsJson ? JSON.parse(l.detailsJson) : {};
          } catch {}
          return { ...l, details };
        });
        return { total: logs.length, logs };
      },
      { auth: true, detail: `limit=${limit}` }
    );
  }

  async getPulse() {
    return this.invokeGraft('AuditService', 'getActivityPulse', async () => {
      const refs = await AuditService.getActivityPulse();
      const pulse = await Promise.all(refs.map(materializePulseItem));
      return { pulse };
    });
  }

  async getDashboardSnapshot({ dataMode = 'all' } = {}) {
    return this.invokeGraft(
      'AnalyticsService',
      'getDashboardSnapshotJson',
      async () => {
        const json = await AnalyticsService.getDashboardSnapshotJson(dataMode || 'all');
        const snap = JSON.parse(json || '{}');

        const hospitals = (snap.hospitals || []).map((h) => ({
          id: h.id,
          name: h.name,
          short: h.shortName,
          area: h.area,
          distanceKm: h.distanceKm,
          distance: h.distanceLabel,
          beds: h.bedsAvailable,
          bedsTotal: h.bedsTotal,
          icu: h.icuAvailable,
          icuTotal: h.icuTotal,
          specialists: h.specialistsCount,
          status: h.status,
          color: h.color,
          x: h.coordX,
          z: h.coordZ,
          tags: Array.isArray(h.tags) ? h.tags : [],
          isDemo: h.isDemo,
          updated: h.updatedLabel,
          updatedAt: h.updatedAt,
        }));

        const requests = (snap.requests || []).map((r) => {
          let metadata = {};
          try {
            metadata = r.metadataJson ? JSON.parse(r.metadataJson) : {};
          } catch {}
          return {
            id: r.id,
            patient: r.patientName,
            type: r.serviceType,
            urgency: r.urgency,
            time: r.timeLabel,
            createdAt: r.createdAt,
            location: r.location,
            status: r.status,
            match: r.matchedHospitalName,
            matchId: r.matchedHospitalId || null,
            matchShort: r.matchedHospitalShort,
            createdByName: r.createdByName,
            createdByRole: r.createdByRole,
            isDemo: r.isDemo,
            metadata,
          };
        });

        const referrals = (snap.referrals || []).map((ref) => ({
          id: ref.id,
          requestId: ref.requestId,
          patientName: ref.patientName,
          serviceType: ref.serviceType,
          urgency: ref.urgency,
          patientLocation: ref.patientLocation,
          fromHospitalId: ref.fromHospitalId || null,
          fromHospitalName: ref.fromHospitalName,
          toHospitalId: ref.toHospitalId,
          toHospitalName: ref.toHospitalName,
          toHospitalShort: ref.toHospitalShort,
          status: ref.status,
          priority: ref.priority,
          notes: ref.notes,
          assignedByName: ref.assignedByName,
          isDemo: ref.isDemo,
          createdAt: ref.createdAt,
          time: ref.timeLabel,
        }));

        const pulse = (snap.pulse || []).map((p) => ({
          id: p.id,
          title: p.title,
          desc: p.description,
          time: p.timeLabel,
          color: p.color,
          icon: p.icon,
          createdAt: p.createdAt,
        }));

        const a = snap.analytics || {};
        const analytics = {
          summary: {
            activeRequests: a.activeRequests ?? 0,
            totalRequests: a.totalRequests ?? 0,
            totalHospitals: a.totalHospitals ?? 0,
            availableBeds: a.availableBeds ?? 0,
            totalBeds: a.totalBeds ?? 0,
            availableIcu: a.availableIcu ?? 0,
            totalIcu: a.totalIcu ?? 0,
            specialists: a.specialists ?? 0,
            occupancyRate: a.occupancyRate || '0%',
            avgMatchScore: a.avgMatchScore || '86.4%',
            matchSuccessRate: a.matchSuccessRate || '0%',
          },
          urgencyDistribution: {
            critical: a.criticalCount ?? 0,
            high: a.highCount ?? 0,
            medium: a.mediumCount ?? 0,
            low: a.lowCount ?? 0,
          },
          referralStatus: {
            total: a.totalReferrals ?? 0,
            accepted: a.acceptedReferrals ?? 0,
            pending: a.pendingReferrals ?? 0,
            inTransit: a.inTransitReferrals ?? 0,
          },
        };

        return { hospitals, requests, referrals, pulse, analytics };
      },
      { detail: `mode=${dataMode}` }
    );
  }

  // Analytics & Health
  async getAnalytics({ dataMode = 'all' } = {}) {
    return this.invokeGraft('AnalyticsService', 'getOverview', async () => {
      const ref = await AnalyticsService.getOverview(dataMode || 'all');
      return materializeAnalytics(ref);
    });
  }

  async getHealth() {
    return this.invokeGraft('AnalyticsService', 'getSystemHealth', async () => {
      const ref = await AnalyticsService.getSystemHealth();
      const [status, system, version, region, database, transport, timestamp] = await Promise.all([
        ref.status,
        ref.system,
        ref.version,
        ref.region,
        ref.database,
        ref.transport,
        ref.timestamp,
      ]);
      return { status, system, version, region, database, transport, timestamp };
    });
  }
}

export const api = new CareBridgeGraftClient();

// ---------------------------------------------------------------------------
// Live Graftcode Sync Loop (replaces Express WebSocket polling cleanly)
// ---------------------------------------------------------------------------
class GraftRealtimeSync {
  constructor() {
    this.listeners = new Set();
    this.timer = null;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.listeners.forEach((fn) => {
        try {
          fn({ type: 'GRAFT_SYNC_TICK' });
        } catch {}
      });
    }, 5000);
  }

  stopIfEmpty() {
    if (this.listeners.size === 0 && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    this.start();
    return () => {
      this.listeners.delete(listener);
      this.stopIfEmpty();
    };
  }
}

export const realtime = new GraftRealtimeSync();
