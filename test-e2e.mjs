// End-to-End Graftcode Workflow Verification Test for CareBridge (Zero REST API)
import {
  GraftConfig,
  AuthService,
  HospitalService,
  EmergencyService,
  ReferralService,
  AuditService,
  AnalyticsService,
} from '@graft/npm-carebridge-core';

GraftConfig.host = process.env.GRAFT_HOST ?? 'http://127.0.0.1:8989/h2';
GraftConfig.stateless = false;

async function runTests() {
  console.log('================================================================');
  console.log('CAREBRIDGE GRAFTCODE COMMAND CENTER - E2E VERIFICATION SUITE');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;
  const assert = (condition, title) => {
    if (condition) {
      console.log(`[PASS] ${title}`);
      passed++;
    } else {
      console.error(`[FAIL] ${title}`);
      failed++;
    }
  };

  // 1. Health & DB via Graftcode AnalyticsService
  const health = await AnalyticsService.getSystemHealth();
  const [hStatus, hDb, hTransport] = await Promise.all([health.status, health.database, health.transport]);
  assert(
    hStatus === 'ONLINE' && hDb.includes('PostgreSQL 18') && hTransport.includes('Graftcode'),
    `Graftcode health check confirms ${hDb} (${hTransport})`
  );

  // 2. Persona Logins for All 4 Roles via AuthService
  const roles = ['coordinator', 'hospital_staff', 'paramedic', 'auditor'];
  const tokens = {};
  for (const role of roles) {
    const session = await AuthService.switchPersona(role);
    const [token, userRef] = await Promise.all([session.token, session.user]);
    const [uRole, uName] = await Promise.all([userRef.role, userRef.fullName]);
    assert(Boolean(token) && uRole === role, `Graft AuthService session for '${role}' (${uName})`);
    tokens[role] = token;
  }

  // 3. RBAC Enforcement via RequestContext Headers: Hospital Staff Isolation
  let rbacBlocked = false;
  try {
    await GraftConfig.invokeWithHeaders(
      () => HospitalService.adjustCapacity('H-002', 'beds', -1, 'Unauthorized cross-facility test'),
      { Authorization: `Bearer ${tokens.hospital_staff}` }
    );
  } catch (err) {
    rbacBlocked = String(err.message).includes('only authorized to manage their assigned facility');
  }
  assert(rbacBlocked, 'Graft RequestContext RBAC blocks hospital staff from altering H-002');

  const staffAllowed = await GraftConfig.invokeWithHeaders(
    () => HospitalService.adjustCapacity('H-001', 'beds', 0, 'Graft E2E authorized check'),
    { Authorization: `Bearer ${tokens.hospital_staff}` }
  );
  assert((await staffAllowed.id) === 'H-001', 'Graft RequestContext RBAC permits hospital staff on assigned H-001');

  // 4. Paramedic Creates New Emergency Request via EmergencyService
  const createdReq = await GraftConfig.invokeWithHeaders(
    () =>
      EmergencyService.createRequest(
        'E2E Graft Patient #1',
        'Cardiac evaluation',
        'Critical',
        'Sector 62 Highway Overpass, Noida',
        false
      ),
    { Authorization: `Bearer ${tokens.paramedic}` }
  );
  const [reqId, reqStatus] = await Promise.all([createdReq.id, createdReq.status]);
  assert(Boolean(reqId) && reqStatus === 'New request', `Paramedic intake logged case ${reqId} via Graft`);

  // 5. Intelligent Hospital Matching Algorithm
  const matchRes = await EmergencyService.getRequestWithMatches(reqId);
  const rankings = await matchRes.matches;
  const topHospitalRef = rankings[0];
  const [topId, topName, topScore, topRationale] = await Promise.all([
    topHospitalRef.hospitalId,
    topHospitalRef.hospitalName,
    topHospitalRef.score,
    topHospitalRef.rationale,
  ]);
  assert(rankings.length >= 5, `Matching engine evaluated ${rankings.length} facilities via Graft`);
  console.log(`       -> Top Recommendation: ${topName} (Score: ${topScore}%)`);
  console.log(`       -> Rationale: ${topRationale}`);
  assert(topScore >= 70, 'Top recommended hospital has high capability & resource score');

  // 6. Coordinator Dispatches Referral via ReferralService
  const createdRef = await GraftConfig.invokeWithHeaders(
    () =>
      ReferralService.createReferral(
        reqId,
        topId,
        '',
        'Critical',
        'Graftcode E2E automated critical referral dispatch'
      ),
    { Authorization: `Bearer ${tokens.coordinator}` }
  );
  const refId = await createdRef.id;
  assert(Boolean(refId), `Referral ${refId} dispatched to ${topName} via Graft`);

  // 7. Referral Lifecycle: Accepted (deducts bed) -> In Transit -> Completed
  const acceptedRef = await GraftConfig.invokeWithHeaders(
    () => ReferralService.advanceReferralStatus(refId, 'Accepted', 'ICU bed reserved via Graft'),
    { Authorization: `Bearer ${tokens.coordinator}` }
  );
  assert((await acceptedRef.status) === 'Accepted', `Referral ${refId} advanced to 'Accepted' (Beds reserved)`);

  const transitRef = await GraftConfig.invokeWithHeaders(
    () => ReferralService.advanceReferralStatus(refId, 'In Transit', 'Ambulance en route'),
    { Authorization: `Bearer ${tokens.coordinator}` }
  );
  assert((await transitRef.status) === 'In Transit', `Referral ${refId} advanced to 'In Transit'`);

  const completedRef = await GraftConfig.invokeWithHeaders(
    () => ReferralService.advanceReferralStatus(refId, 'Completed', 'Patient admitted to ward'),
    { Authorization: `Bearer ${tokens.coordinator}` }
  );
  assert((await completedRef.status) === 'Completed', `Referral ${refId} advanced to 'Completed'`);

  // 8. Zero-Login Public Citizen SOS Dispatch
  const sosReceipt = await EmergencyService.dispatchPublicSos(
    'Graft SOS Citizen',
    'Trauma assessment',
    'Noida Expressway KM 14',
    28.585,
    77.365,
    '+91 98765 00000'
  );
  const [sosOk, sosReqId, sosHospName] = await Promise.all([
    sosReceipt.success,
    sosReceipt.requestId,
    sosReceipt.matchedHospitalName,
  ]);
  assert(sosOk && Boolean(sosReqId), `Zero-login Public SOS dispatched ${sosReqId} -> ${sosHospName}`);

  // 9. Clinical Auditor Immutable Audit Trail via RequestContext
  const auditEntries = await GraftConfig.invokeWithHeaders(
    () => AuditService.getAuditLogs(10, 0, ''),
    { Authorization: `Bearer ${tokens.auditor}` }
  );
  assert(auditEntries.length > 0, `Clinical auditor retrieved ${auditEntries.length} immutable audit entries via Graft`);

  // 10. Data Mode Isolation (Live vs Demo)
  const [liveHosp, demoHosp, allHosp] = await Promise.all([
    HospitalService.listHospitals('live', 'All', ''),
    HospitalService.listHospitals('demo', 'All', ''),
    HospitalService.listHospitals('all', 'All', ''),
  ]);
  assert(
    liveHosp.length > 0 && demoHosp.length > 0 && allHosp.length === liveHosp.length + demoHosp.length,
    `Data isolation verified via Graft: ${liveHosp.length} live, ${demoHosp.length} demo, ${allHosp.length} unified`
  );

  // 11. Unified UGM & Vite h2c Proxy Check
  const ugmRes = await fetch('http://127.0.0.1:8080/libraries');
  assert(ugmRes.ok, 'Graftcode UGM (/libraries) endpoint responds HTTP 200');

  console.log('\n================================================================');
  console.log(`RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Fatal E2E error:', err);
  process.exit(1);
});
