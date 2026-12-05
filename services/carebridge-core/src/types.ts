export class UserProfile {
  id: string = '';
  email: string = '';
  fullName: string = '';
  role: string = '';
  hospitalId: string = '';
  hospitalName: string = '';
  badgeNumber: string = '';
  avatarInitials: string = '';
  isActive: boolean = true;
  createdAt: string = '';
}

export class AuthSession {
  token: string = '';
  user: UserProfile = new UserProfile();
}

export class HospitalInfo {
  id: string = '';
  name: string = '';
  shortName: string = '';
  area: string = '';
  distanceKm: number = 0;
  distanceLabel: string = '';
  bedsAvailable: number = 0;
  bedsTotal: number = 0;
  icuAvailable: number = 0;
  icuTotal: number = 0;
  specialistsCount: number = 0;
  status: string = '';
  color: string = '';
  coordX: number = 0;
  coordZ: number = 0;
  tags: string[] = [];
  isDemo: boolean = false;
  updatedLabel: string = '';
  updatedAt: string = '';
}

export class HospitalMatchScore {
  hospitalId: string = '';
  hospitalName: string = '';
  shortName: string = '';
  area: string = '';
  distanceKm: number = 0;
  score: number = 0;
  capabilityMatch: number = 0;
  bedScore: number = 0;
  distanceScore: number = 0;
  bedsAvailable: number = 0;
  icuAvailable: number = 0;
  specialists: number = 0;
  status: string = '';
  rationale: string = '';
}

export class EmergencyRequestInfo {
  id: string = '';
  patientName: string = '';
  serviceType: string = '';
  urgency: string = '';
  timeLabel: string = '';
  createdAt: string = '';
  location: string = '';
  status: string = '';
  matchedHospitalName: string = '';
  matchedHospitalId: string = '';
  matchedHospitalShort: string = '';
  createdByName: string = '';
  createdByRole: string = '';
  isDemo: boolean = false;
  metadataJson: string = '';
}

export class RequestWithMatches {
  request: EmergencyRequestInfo = new EmergencyRequestInfo();
  matches: HospitalMatchScore[] = [];
}

export class PublicSosReceipt {
  success: boolean = false;
  requestId: string = '';
  referralId: string = '';
  ambulanceUnit: string = '';
  etaMinutes: number = 0;
  matchedHospitalId: string = '';
  matchedHospitalName: string = '';
  matchedHospitalArea: string = '';
  matchedHospitalDistanceKm: number = 0;
  latitude: number = 0;
  longitude: number = 0;
  message: string = '';
}

export class ReferralInfo {
  id: string = '';
  requestId: string = '';
  patientName: string = '';
  serviceType: string = '';
  urgency: string = '';
  patientLocation: string = '';
  fromHospitalId: string = '';
  fromHospitalName: string = '';
  toHospitalId: string = '';
  toHospitalName: string = '';
  toHospitalShort: string = '';
  status: string = '';
  priority: string = '';
  notes: string = '';
  assignedByName: string = '';
  isDemo: boolean = false;
  createdAt: string = '';
  timeLabel: string = '';
}

export class AuditLogEntry {
  id: number = 0;
  userId: string = '';
  userName: string = '';
  userRole: string = '';
  action: string = '';
  entityType: string = '';
  entityId: string = '';
  detailsJson: string = '';
  ipAddress: string = '';
  createdAt: string = '';
  timeFormatted: string = '';
  dateFormatted: string = '';
}

export class ActivityPulseItem {
  id: number = 0;
  title: string = '';
  description: string = '';
  timeLabel: string = '';
  color: string = '';
  icon: string = '';
  createdAt: string = '';
}

export class AnalyticsOverview {
  activeRequests: number = 0;
  totalRequests: number = 0;
  totalHospitals: number = 0;
  availableBeds: number = 0;
  totalBeds: number = 0;
  availableIcu: number = 0;
  totalIcu: number = 0;
  specialists: number = 0;
  occupancyRate: string = '';
  avgMatchScore: string = '';
  matchSuccessRate: string = '';
  criticalCount: number = 0;
  highCount: number = 0;
  mediumCount: number = 0;
  lowCount: number = 0;
  totalReferrals: number = 0;
  acceptedReferrals: number = 0;
  pendingReferrals: number = 0;
  inTransitReferrals: number = 0;
}

export class SystemHealthInfo {
  status: string = '';
  system: string = '';
  version: string = '';
  region: string = '';
  database: string = '';
  transport: string = '';
  timestamp: string = '';
}

export class DashboardSnapshot {
  hospitals: HospitalInfo[] = [];
  requests: EmergencyRequestInfo[] = [];
  referrals: ReferralInfo[] = [];
  pulse: ActivityPulseItem[] = [];
  analytics: AnalyticsOverview = new AnalyticsOverview();
}
