import {
  GraftConfig,
  AuthService,
  HospitalService,
  EmergencyService,
  ReferralService,
  AnalyticsService,
  AuditService,
} from '@graft/npm-carebridge-core';

GraftConfig.host = process.env.GRAFT_HOST ?? 'http://127.0.0.1:8989/h2';
GraftConfig.stateless = false;

async function readHospital(h) {
  const [id, name, shortName, area, distanceKm, distanceLabel, bedsAvailable, bedsTotal, icuAvailable, icuTotal, specialistsCount, status, color, coordX, coordZ, tags, isDemo, updatedLabel] = await Promise.all([
    h.id, h.name, h.shortName, h.area, h.distanceKm, h.distanceLabel,
    h.bedsAvailable, h.bedsTotal, h.icuAvailable, h.icuTotal,
    h.specialistsCount, h.status, h.color, h.coordX, h.coordZ, h.tags, h.isDemo, h.updatedLabel,
  ]);
  return { id, name, shortName, area, distanceKm, distanceLabel, bedsAvailable, bedsTotal, icuAvailable, icuTotal, specialistsCount, status, color, coordX, coordZ, tags, isDemo, updatedLabel };
}

async function main() {
  const t0 = Date.now();
  const hospitals = await HospitalService.listHospitals('all', 'All', '');
  const list = await Promise.all(hospitals.map(readHospital));
  console.log(`Loaded ${list.length} hospitals (18 fields each) in ${Date.now() - t0}ms`);
  console.log('Sample:', list[0].id, list[0].name, list[0].tags);

  const t1 = Date.now();
  const coordSession = await AuthService.switchPersona('coordinator');
  const token = await coordSession.token;
  const userObj = await coordSession.user;
  const role = await userObj.role;
  console.log(`Auth + token (${Date.now() - t1}ms):`, await userObj.fullName, role);

  const t2 = Date.now();
  const reqs = await EmergencyService.listRequests('all', 'All', 'All', '');
  console.log(`Requests (${reqs.length}) fetched in ${Date.now() - t2}ms`);

  const t3 = Date.now();
  const refs = await ReferralService.listReferrals('all', 'All', '');
  console.log(`Referrals (${refs.length}) fetched in ${Date.now() - t3}ms`);

  const t4 = Date.now();
  const logs = await GraftConfig.invokeWithHeaders(
    () => AuditService.getAuditLogs(10, 0, ''),
    { Authorization: `Bearer ${token}` }
  );
  console.log(`Audit logs (${logs.length}) with RequestContext JWT in ${Date.now() - t4}ms`);

  const t5 = Date.now();
  const ana = await AnalyticsService.getOverview('all');
  console.log(`Analytics occupancyRate=${await ana.occupancyRate} in ${Date.now() - t5}ms`);

  process.exit(0);
}

main().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
