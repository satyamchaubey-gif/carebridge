import { HospitalMatchScore } from '../types';

const SERVICE_TAG_MAP: Record<string, string[]> = {
  'Trauma assessment': ['Trauma', 'Emergency'],
  'Cardiac evaluation': ['Cardiac', 'CathLab'],
  'Orthopaedic consult': ['Orthopaedic', 'Surgery'],
  'Neurology assessment': ['Neuro', 'Stroke'],
  'ICU admission review': ['ICU', 'Critical Care'],
  'General emergency': ['General', 'Emergency'],
};

export interface HospitalRow {
  id: string;
  name: string;
  short_name: string;
  area: string;
  distance_km: string | number;
  general_beds_total: number;
  general_beds_available: number;
  icu_beds_total: number;
  icu_beds_available: number;
  specialists_count: number;
  status: string;
  color: string;
  coord_x: string | number;
  coord_z: string | number;
  tags: string[];
  is_demo: boolean;
  updated_at: Date | string;
}

export function evaluateHospitalMatch(
  request: { service_type?: string; urgency?: string },
  hospital: HospitalRow
): HospitalMatchScore {
  const service = request.service_type || 'General emergency';
  const urgency = request.urgency || 'Medium';
  const hospitalTags = hospital.tags || [];

  const requiredTags = SERVICE_TAG_MAP[service] || ['General'];
  let capabilityMatch = 40;
  const hasExact = requiredTags.some((tag) => hospitalTags.includes(tag));
  if (hasExact) {
    capabilityMatch = 95;
  } else if (hospitalTags.includes('General')) {
    capabilityMatch = 65;
  }

  const bedsAvail = Number(hospital.general_beds_available ?? 0);
  const icuAvail = Number(hospital.icu_beds_available ?? 0);
  const specialists = Number(hospital.specialists_count ?? 0);

  let bedScore = 50;
  if (urgency === 'Critical') {
    if (icuAvail >= 3) bedScore = 95;
    else if (icuAvail >= 1) bedScore = 75;
    else bedScore = 15;
  } else {
    if (bedsAvail >= 10) bedScore = 95;
    else if (bedsAvail >= 5) bedScore = 80;
    else if (bedsAvail >= 1) bedScore = 55;
    else bedScore = 20;
  }

  const specialistScore = Math.min(100, Math.round(specialists * 10));
  const dist = Number(hospital.distance_km || 5.0);
  const distanceScore = Math.max(20, Math.min(100, Math.round(100 - dist * 5.5)));

  const weights =
    urgency === 'Critical'
      ? { cap: 0.35, res: 0.35, dist: 0.2, spec: 0.1 }
      : urgency === 'High'
      ? { cap: 0.35, res: 0.3, dist: 0.25, spec: 0.1 }
      : { cap: 0.3, res: 0.25, dist: 0.35, spec: 0.1 };

  let rawScore =
    capabilityMatch * weights.cap +
    bedScore * weights.res +
    distanceScore * weights.dist +
    specialistScore * weights.spec;

  if (hospital.status === 'At capacity' || (bedsAvail === 0 && icuAvail === 0)) {
    rawScore = Math.min(rawScore, 58);
  } else if (hospital.status === 'Limited') {
    rawScore = Math.min(rawScore, 89);
  }

  const finalScore = Math.min(99, Math.max(25, Math.round(rawScore)));

  const rationale: string[] = [];
  if (hasExact) rationale.push(`Primary capability match: ${requiredTags[0]}`);
  if (urgency === 'Critical' && icuAvail > 0) rationale.push(`${icuAvail} ICU beds ready`);
  if (dist < 4.0) rationale.push(`Rapid transit: ${dist} km`);
  if (bedsAvail > 8) rationale.push(`High bed availability (${bedsAvail})`);
  if (hospital.status === 'At capacity') rationale.push('Warning: Facility reports high saturation');

  return {
    hospitalId: hospital.id,
    hospitalName: hospital.name,
    shortName: hospital.short_name,
    area: hospital.area,
    distanceKm: dist,
    score: finalScore,
    capabilityMatch,
    bedScore,
    distanceScore,
    bedsAvailable: bedsAvail,
    icuAvailable: icuAvail,
    specialists,
    status: hospital.status,
    rationale: rationale.join(' • ') || 'Standard regional emergency facility',
  };
}

export function rankHospitalsForRequest(
  request: { service_type?: string; urgency?: string },
  hospitals: HospitalRow[]
): HospitalMatchScore[] {
  return hospitals.map((h) => evaluateHospitalMatch(request, h)).sort((a, b) => b.score - a.score);
}
