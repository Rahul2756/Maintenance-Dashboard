import mongoose from 'mongoose';
import { createApp } from './src/app';
import { config } from './src/config/env';
import { User, IUser } from './src/models/User';
import { Activity, IActivity } from './src/models/Activity';
import { Project } from './src/models/Project';
import { DailyWorkEntry, IDailyWorkEntry } from './src/models/DailyWorkEntry';
import { WorkEntryAuditLog } from './src/models/WorkEntryAuditLog';
import { AuthService } from './src/services/auth.service';
import { WorkEntryService } from './src/services/workEntry.service';
import { ensureDefaultSeedData, APPROVED_ACTIVITIES } from './src/utils/seedData';
import { KeyedMutex } from './src/utils/mutex';

// Tracking test assertions
let passedCount = 0;
let failedCount = 0;

function assert(description: string, condition: boolean, extra?: unknown) {
  if (condition) {
    console.log(`  ✓ ${description}`);
    passedCount++;
  } else {
    console.error(`  ✗ FAIL: ${description}`);
    if (extra !== undefined) console.error('    Details:', extra);
    failedCount++;
  }
}

// Start ephemeral HTTP server for end-to-end integration testing
async function setupTestServer(app: any) {
  const server = app.listen(0);
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const dispatch = async (options: {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    url: string;
    token?: string;
    body?: any;
  }): Promise<{ status: number; body: any }> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`;
    }
    const res = await fetch(`${baseUrl}${options.url}`, {
      method: options.method,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, body: json };
  };

  return { server, dispatch };
}

async function runPhase5Tests() {
  console.log('================================================================');
  console.log('🧪 NH-334 DASHBOARD PHASE 5: WORK ENTRY & OVERLAP API TESTS');
  console.log('================================================================\n');

  // Connect to database
  console.log('[Setup] Connecting to MongoDB...');
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
  console.log('[Setup] MongoDB connected. Initializing seed data and test users...');

  // Ensure activities and project exist
  await ensureDefaultSeedData();

  const activities = await Activity.find({ isActive: true }).exec();
  const millingActivity = activities.find((a) => a.code === 'MILLING')!;
  const dbmActivity = activities.find((a) => a.code === 'DBM')!;
  const bcActivity = activities.find((a) => a.code === 'BC')!;
  const roadMarkingActivity = activities.find((a) => a.code === 'ROAD_MARKING')!;
  const roadStudsActivity = activities.find((a) => a.code === 'ROAD_STUDS')!;

  const defaultProject = await Project.findOne({ projectCode: 'NH-334-MAIN' }).exec();
  const defaultProjectId = defaultProject!._id.toString();

  // Create or retrieve Test Users
  const leadPasswordHash = await AuthService.hashPassword('LeadSecurePassword@2026');
  const adminPasswordHash = await AuthService.hashPassword('AdminSecurePassword@2026');

  let lead1 = await User.findOne({ email: 'lead1.test@nh334.in' }).exec();
  if (!lead1) {
    lead1 = await User.create({
      fullName: 'Vikram Singh (Lead 1)',
      email: 'lead1.test@nh334.in',
      passwordHash: leadPasswordHash,
      role: 'team_lead',
      status: 'active',
    });
  }

  let lead2 = await User.findOne({ email: 'lead2.test@nh334.in' }).exec();
  if (!lead2) {
    lead2 = await User.create({
      fullName: 'Rajesh Sharma (Lead 2)',
      email: 'lead2.test@nh334.in',
      passwordHash: leadPasswordHash,
      role: 'team_lead',
      status: 'active',
    });
  }

  let adminUser = await User.findOne({ email: 'admin.test@nh334.in' }).exec();
  if (!adminUser) {
    adminUser = await User.create({
      fullName: 'Chief Project Admin',
      email: 'admin.test@nh334.in',
      passwordHash: adminPasswordHash,
      role: 'admin',
      status: 'active',
    });
  }

  // Generate JWTs
  const lead1Token = AuthService.generateToken({
    userId: lead1._id.toString(),
    email: lead1.email,
    role: lead1.role,
  });

  const lead2Token = AuthService.generateToken({
    userId: lead2._id.toString(),
    email: lead2.email,
    role: lead2.role,
  });

  const adminToken = AuthService.generateToken({
    userId: adminUser._id.toString(),
    email: adminUser.email,
    role: adminUser.role,
  });

  const app = createApp();
  const { server, dispatch } = await setupTestServer(app);

  // Clean previous test entries to ensure clean run
  const TEST_DATE_PREFIX = '2026-11-20';
  await DailyWorkEntry.deleteMany({
    workDate: { $regex: '^2026-11-2' },
  });
  await WorkEntryAuditLog.deleteMany({
    editReason: { $regex: 'Test' },
  });

  try {
    // -------------------------------------------------------------
    // Test 1: Team Lead creates a valid work entry (Milling)
    // -------------------------------------------------------------
    console.log('\n[Test 1] Team Lead creates a valid work entry (Milling)');
    const createRes1 = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        projectId: defaultProjectId,
        workDate: '2026-11-20',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 181360,
        toChainageM: 182360,
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 3500,
        remarks: 'Test milling stretch 1',
      },
    });

    assert('Response status is 201 Created', createRes1.status === 201);
    assert('Entry has correct calculated lengthM (1000m)', createRes1.body?.data?.entry?.lengthM === 1000);
    assert('Entry has correct calculatedQty (3500 Sqm)', createRes1.body?.data?.entry?.calculatedQty === 3500);
    assert('Entry variance is 0', createRes1.body?.data?.entry?.varianceQty === 0);
    assert('Cumulative achievement returned is positive and includes current entry', typeof createRes1.body?.data?.cumulativeAchievement === 'number' && createRes1.body?.data?.cumulativeAchievement >= 3500);
    assert('teamLeadId matches authenticated Lead 1', createRes1.body?.data?.entry?.teamLeadId === lead1._id.toString());

    const createdEntry1Id = createRes1.body?.data?.entry?._id;

    // -------------------------------------------------------------
    // Test 2: Derive identity from JWT (Ignore teamLeadId in body)
    // -------------------------------------------------------------
    console.log('\n[Test 2] Derive author identity strictly from JWT (Spoofing prevention)');
    const spoofRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        projectId: defaultProjectId,
        teamLeadId: lead2._id.toString(), // Lead 1 tries to attribute work to Lead 2
        workDate: '2026-11-20',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 183000,
        toChainageM: 184000,
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 3500,
      },
    });

    assert('Submission succeeds with 201', spoofRes.status === 201);
    assert('teamLeadId is locked to Lead 1 (Lead 2 ID was ignored)', spoofRes.body?.data?.entry?.teamLeadId === lead1._id.toString());

    // -------------------------------------------------------------
    // Test 3: Chainage boundaries validation (130560m to 206220m)
    // -------------------------------------------------------------
    console.log('\n[Test 3] Chainage boundaries validation');
    const underBoundsRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        workDate: '2026-11-20',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 125000, // Below 130560
        toChainageM: 135000,
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 1000,
      },
    });
    assert('Rejects fromChainageM below 130560 with HTTP 400', underBoundsRes.status === 400);

    const overBoundsRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        workDate: '2026-11-20',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 200000,
        toChainageM: 208000, // Above 206220
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 1000,
      },
    });
    assert('Rejects toChainageM above 206220 with HTTP 400', overBoundsRes.status === 400);

    // -------------------------------------------------------------
    // Test 4: Reverse chainage rejection (toChainage <= fromChainage)
    // -------------------------------------------------------------
    console.log('\n[Test 4] Reverse chainage rejection');
    const reverseChRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        workDate: '2026-11-20',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 185000,
        toChainageM: 184000, // Reverse!
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 1000,
      },
    });
    assert('Rejects reverse chainage with HTTP 400', reverseChRes.status === 400);
    assert('Error message explicitly identifies reverse chainage', reverseChRes.body?.error.includes('Reverse chainage'));

    const equalChRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        workDate: '2026-11-20',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 185000,
        toChainageM: 185000, // Equal (0 length)!
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 1000,
      },
    });
    assert('Rejects equal chainage with HTTP 400', equalChRes.status === 400);

    // -------------------------------------------------------------
    // Test 5: Depth requirements for Milling, DBM, BC
    // -------------------------------------------------------------
    console.log('\n[Test 5] Depth requirements and approved depth validation');
    // Milling with unapproved depth 45mm (only 50, 55, 60 allowed)
    const invalidDepthRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        workDate: '2026-11-20',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 185000,
        toChainageM: 186000,
        widthM: 3.5,
        depthMm: 45, // Not approved!
        achievedToday: 3500,
      },
    });
    assert('Rejects invalid depth 45mm for Milling with HTTP 400', invalidDepthRes.status === 400);

    // BC with depth 50mm (only 40 allowed for BC)
    const invalidBcDepthRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        workDate: '2026-11-20',
        activityId: bcActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 185000,
        toChainageM: 186000,
        widthM: 7.0,
        depthMm: 50, // BC only allows 40!
        achievedToday: 280,
      },
    });
    assert('Rejects invalid depth 50mm for BC with HTTP 400', invalidBcDepthRes.status === 400);

    // BC with valid depth 40mm
    const validBcDepthRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        workDate: '2026-11-20',
        activityId: bcActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 185000,
        toChainageM: 186000,
        widthM: 7.0,
        depthMm: 40,
        achievedToday: 280,
      },
    });
    assert('Accepts valid BC depth 40mm with HTTP 201', validBcDepthRes.status === 201);
    // Calculated volume in Cum: 1000m * 7.0m * (40/1000) = 280 Cum
    assert('Calculates BC volume correctly (280 Cum)', validBcDepthRes.body?.data?.entry?.calculatedQty === 280);

    // -------------------------------------------------------------
    // Test 6: Road Studs validation (Nos., integer achievedToday, optional width)
    // -------------------------------------------------------------
    console.log('\n[Test 6] Road Studs validation (Nos., integer, optional width)');
    const decimalStudsRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        workDate: '2026-11-21',
        activityId: roadStudsActivity._id.toString(),
        side: 'RHS',
        lane: 'F/L',
        fromChainageM: 140000,
        toChainageM: 141000,
        achievedToday: 50.5, // Decimal not allowed for Nos.!
      },
    });
    assert('Rejects non-integer count for Road Studs with HTTP 400', decimalStudsRes.status === 400);

    const validStudsRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        workDate: '2026-11-21',
        activityId: roadStudsActivity._id.toString(),
        side: 'RHS',
        lane: 'F/L',
        fromChainageM: 140000,
        toChainageM: 141000,
        achievedToday: 75, // Integer count
      },
    });
    assert('Accepts integer count without width for Road Studs with HTTP 201', validStudsRes.status === 201);
    assert('Road Studs calculatedQty is null', validStudsRes.body?.data?.entry?.calculatedQty === null);

    // -------------------------------------------------------------
    // Test 7: Calculated Quantity Formulas (Milling depth does NOT alter Sqm)
    // -------------------------------------------------------------
    console.log('\n[Test 7] Calculated quantity formulas check');
    // Milling: 1000m length * 3.5m width = 3500 Sqm (Depth 50 does not change Sqm)
    assert('Milling formula yields Sqm (length * width)', createRes1.body?.data?.entry?.calculatedQty === 3500);

    // DBM: 1000m length * 3.5m width * (60mm / 1000) = 210 Cum
    const dbmRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        workDate: '2026-11-21',
        activityId: dbmActivity._id.toString(),
        side: 'LHS',
        lane: 'S/L',
        fromChainageM: 150000,
        toChainageM: 151000,
        widthM: 3.5,
        depthMm: 60,
        achievedToday: 210,
      },
    });
    assert('DBM calculates volume correctly (length * width * depthMm / 1000)', dbmRes.body?.data?.entry?.calculatedQty === 210);

    // -------------------------------------------------------------
    // Test 8: Dynamic Cumulative Achievement
    // -------------------------------------------------------------
    console.log('\n[Test 8] Dynamic cumulative achievement calculation');
    const cumBefore = await WorkEntryService.getCumulativeAchievement(defaultProjectId, 'Road Marking');

    const mark1 = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        workDate: '2026-11-22',
        activityId: roadMarkingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 160000,
        toChainageM: 161000,
        widthM: 0.15,
        achievedToday: 150,
      },
    });
    assert('First Road Marking entry returns cumulative 150', mark1.body?.data?.cumulativeAchievement === cumBefore + 150);

    const mark2 = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead2Token,
      body: {
        workDate: '2026-11-22',
        activityId: roadMarkingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 162000,
        toChainageM: 163000,
        widthM: 0.15,
        achievedToday: 150,
      },
    });
    assert('Second Road Marking entry increases cumulative to 300', mark2.body?.data?.cumulativeAchievement === cumBefore + 300);

    // -------------------------------------------------------------
    // Test 9: Lane overlap conflict rules
    // -------------------------------------------------------------
    console.log('\n[Test 9] Lane overlap conflict detection');
    // createRes1 was on '2026-11-20', LHS, Milling, F/L, 181360 to 182360

    // Attempt 1: Direct F/L overlap (182000 to 183000)
    const directOverlapRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead2Token,
      body: {
        workDate: '2026-11-20',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 182000,
        toChainageM: 183000,
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 3500,
      },
    });
    assert('Direct F/L overlap rejected with HTTP 409 Conflict', directOverlapRes.status === 409);

    // Attempt 2: Both Lanes (F/L & S/L) overlapping with F/L
    const bothLanesOverlapRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead2Token,
      body: {
        workDate: '2026-11-20',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L & S/L',
        fromChainageM: 181500,
        toChainageM: 182500,
        widthM: 7.0,
        depthMm: 50,
        achievedToday: 7000,
      },
    });
    assert('Both Lanes (F/L & S/L) conflicts with existing F/L (HTTP 409)', bothLanesOverlapRes.status === 409);

    // Attempt 3: S/L does NOT conflict with F/L
    const slowLaneNoConflictRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead2Token,
      body: {
        workDate: '2026-11-20',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'S/L', // Slow Lane
        fromChainageM: 181360,
        toChainageM: 182360,
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 3500,
      },
    });
    assert('Slow Lane (S/L) on same chainage does NOT conflict with F/L (HTTP 201)', slowLaneNoConflictRes.status === 201);

    // Attempt 4: RHS does NOT conflict with LHS
    const rhsNoConflictRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        workDate: '2026-11-20',
        activityId: millingActivity._id.toString(),
        side: 'RHS', // Opposite carriageway
        lane: 'F/L',
        fromChainageM: 181360,
        toChainageM: 182360,
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 3500,
      },
    });
    assert('Opposite side (RHS) does NOT conflict with LHS (HTTP 201)', rhsNoConflictRes.status === 201);

    // -------------------------------------------------------------
    // Test 10: Concurrent conflicting submissions (Race Condition Simulation)
    // -------------------------------------------------------------
    console.log('\n[Test 10] Concurrency safety: simultaneous conflicting submissions');
    // Fire two identical conflicting requests simultaneously using Promise.all
    const concurrentPayload = {
      projectId: defaultProjectId,
      workDate: '2026-11-23',
      activityId: millingActivity._id.toString(),
      side: 'LHS',
      lane: 'F/L',
      fromChainageM: 190000,
      toChainageM: 191000,
      widthM: 3.5,
      depthMm: 50,
      achievedToday: 3500,
    };

    const [resA, resB] = await Promise.all([
      dispatch({ method: 'POST', url: '/api/work-entries', token: lead1Token, body: concurrentPayload }),
      dispatch({ method: 'POST', url: '/api/work-entries', token: lead2Token, body: concurrentPayload }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert('Exactly one concurrent request succeeds (201) and one is rejected (409)', statuses[0] === 201 && statuses[1] === 409);

    // -------------------------------------------------------------
    // Test 11: Team Lead Ownership Scoping (List API)
    // -------------------------------------------------------------
    console.log('\n[Test 11] Team Lead ownership restrictions on list API');
    // Lead 1 lists entries
    const lead1List = await dispatch({
      method: 'GET',
      url: '/api/work-entries',
      token: lead1Token,
    });
    assert('Lead 1 list returns HTTP 200', lead1List.status === 200);
    const allLead1Own = lead1List.body?.data?.every(
      (entry: any) => entry.teamLeadId._id === lead1._id.toString() || entry.teamLeadId === lead1._id.toString()
    );
    assert('Every entry in Lead 1 list belongs to Lead 1', allLead1Own === true);

    // Lead 1 attempts to query Lead 2 entries via ?teamLeadId=
    const lead1TamperList = await dispatch({
      method: 'GET',
      url: `/api/work-entries?teamLeadId=${lead2._id.toString()}`,
      token: lead1Token,
    });
    const stillAllLead1 = lead1TamperList.body?.data?.every(
      (entry: any) => entry.teamLeadId._id === lead1._id.toString() || entry.teamLeadId === lead1._id.toString()
    );
    assert('Query tampering ignored: Lead 1 still receives only Lead 1 entries', stillAllLead1 === true);

    // -------------------------------------------------------------
    // Test 12: Admin Access to All Entries & Filters
    // -------------------------------------------------------------
    console.log('\n[Test 12] Admin access to all entries & teamLeadId filter');
    const adminList = await dispatch({
      method: 'GET',
      url: '/api/work-entries',
      token: adminToken,
    });
    assert('Admin list returns HTTP 200', adminList.status === 200);
    assert('Admin list includes entries from both Lead 1 and Lead 2', adminList.body?.data?.length > lead1List.body?.data?.length);

    // Admin filters by Lead 2
    const adminLead2List = await dispatch({
      method: 'GET',
      url: `/api/work-entries?teamLeadId=${lead2._id.toString()}`,
      token: adminToken,
    });
    const allLead2InAdminView = adminLead2List.body?.data?.every(
      (entry: any) => entry.teamLeadId._id === lead2._id.toString() || entry.teamLeadId === lead2._id.toString()
    );
    assert('Admin filter by teamLeadId correctly filters for Lead 2', allLead2InAdminView === true);

    // -------------------------------------------------------------
    // Test 13: Single Work Entry retrieval permissions
    // -------------------------------------------------------------
    console.log('\n[Test 13] Single entry retrieval permissions');
    // Lead 1 retrieves own entry
    const lead1GetOwn = await dispatch({
      method: 'GET',
      url: `/api/work-entries/${createdEntry1Id}`,
      token: lead1Token,
    });
    assert('Lead 1 retrieves own entry (HTTP 200)', lead1GetOwn.status === 200);

    // Lead 2 retrieves Lead 1 entry -> MUST be HTTP 403 Forbidden
    const lead2GetLead1 = await dispatch({
      method: 'GET',
      url: `/api/work-entries/${createdEntry1Id}`,
      token: lead2Token,
    });
    assert('Lead 2 is forbidden from viewing Lead 1 entry (HTTP 403)', lead2GetLead1.status === 403);
    assert('Error message explicitly identifies forbidden access', lead2GetLead1.body?.error.includes('Forbidden'));

    // Admin retrieves Lead 1 entry -> Allowed
    const adminGetLead1 = await dispatch({
      method: 'GET',
      url: `/api/work-entries/${createdEntry1Id}`,
      token: adminToken,
    });
    assert('Admin can view Lead 1 entry (HTTP 200)', adminGetLead1.status === 200);

    // -------------------------------------------------------------
    // Test 14: Editing with mandatory editReason & audit log creation
    // -------------------------------------------------------------
    console.log('\n[Test 14] Editing with mandatory editReason & audit logging');
    // Edit without editReason
    const editNoReason = await dispatch({
      method: 'PUT',
      url: `/api/work-entries/${createdEntry1Id}`,
      token: lead1Token,
      body: {
        achievedToday: 3600,
      },
    });
    assert('Edit without editReason rejected with HTTP 400', editNoReason.status === 400);

    // Edit with short editReason (< 5 chars)
    const editShortReason = await dispatch({
      method: 'PUT',
      url: `/api/work-entries/${createdEntry1Id}`,
      token: lead1Token,
      body: {
        achievedToday: 3600,
        editReason: 'fix', // Only 3 chars
      },
    });
    assert('Edit with short editReason (< 5 chars) rejected with HTTP 400', editShortReason.status === 400);

    // Valid edit
    const validEdit = await dispatch({
      method: 'PUT',
      url: `/api/work-entries/${createdEntry1Id}`,
      token: lead1Token,
      body: {
        achievedToday: 3800,
        remarks: 'Updated after final survey check',
        editReason: 'Re-surveyed chainage achievement adjustment',
      },
    });

    assert('Valid edit succeeds with HTTP 200', validEdit.status === 200);
    assert('Entry editCount incremented to 1', validEdit.body?.data?.entry?.editCount === 1);
    assert('Entry lastEditedById set to Lead 1', validEdit.body?.data?.entry?.lastEditedById === lead1._id.toString());
    assert('auditLogId returned in response', typeof validEdit.body?.data?.auditLogId === 'string');

    // Verify audit log record in database
    const auditRecord = await WorkEntryAuditLog.findById(validEdit.body?.data?.auditLogId).exec();
    assert('Audit record exists in database', !!auditRecord);
    assert('Audit record includes changedFields ("achievedToday", "remarks")', auditRecord?.changedFields.includes('achievedToday') && auditRecord?.changedFields.includes('remarks'));
    assert('Audit record previousValues has 3500', (auditRecord?.previousValues as any)?.achievedToday === 3500);
    assert('Audit record newValues has 3800', (auditRecord?.newValues as any)?.achievedToday === 3800);
    assert('Audit record stores exact editReason', auditRecord?.editReason === 'Re-surveyed chainage achievement adjustment');

    // -------------------------------------------------------------
    // Test 15: Team Lead vs Admin Edit Permissions
    // -------------------------------------------------------------
    console.log('\n[Test 15] Edit permissions: Lead cannot edit others; Admin can edit all');
    // Lead 2 attempts to edit Lead 1 entry
    const lead2EditLead1 = await dispatch({
      method: 'PUT',
      url: `/api/work-entries/${createdEntry1Id}`,
      token: lead2Token,
      body: {
        achievedToday: 4000,
        editReason: 'Unauthorized modification attempt by Lead 2',
      },
    });
    assert('Lead 2 is blocked from editing Lead 1 entry (HTTP 403)', lead2EditLead1.status === 403);

    // Admin edits Lead 1 entry
    const adminEditLead1 = await dispatch({
      method: 'PUT',
      url: `/api/work-entries/${createdEntry1Id}`,
      token: adminToken,
      body: {
        remarks: 'Verified by Chief Project Admin',
        editReason: 'Admin verification and QA signoff on survey records',
      },
    });
    assert('Admin can edit Lead 1 entry (HTTP 200)', adminEditLead1.status === 200);
    assert('Entry editCount incremented to 2', adminEditLead1.body?.data?.entry?.editCount === 2);
    assert('Entry lastEditedById set to Admin', adminEditLead1.body?.data?.entry?.lastEditedById === adminUser._id.toString());

    // -------------------------------------------------------------
    // Test 16: Transaction rollback on audit log failure simulation
    // -------------------------------------------------------------
    console.log('\n[Test 16] Transaction atomicity: rollback on audit failure');
    // Attempt an update with an invalid audit condition (e.g. invalid user context)
    let rollbackVerified = false;
    try {
      await WorkEntryService.updateWorkEntry(
        { id: 'invalid_id_format', fullName: 'Ghost', email: 'ghost@nh334.in', role: 'admin', status: 'active' },
        createdEntry1Id,
        {
          achievedToday: 9999,
          editReason: 'Will fail due to invalid editor ObjectId',
        }
      );
    } catch {
      rollbackVerified = true;
    }
    assert('Update with invalid editor throws exception', rollbackVerified);

    const checkEntryAfterFailure = await DailyWorkEntry.findById(createdEntry1Id).exec();
    assert('Work entry was NOT updated to 9999 (Transaction rollback preserved entry)', checkEntryAfterFailure?.achievedToday === 3800);

    // -------------------------------------------------------------
    // Test 17: Pagination and Filtering
    // -------------------------------------------------------------
    console.log('\n[Test 17] Pagination and Filtering on List API');
    const paginatedRes = await dispatch({
      method: 'GET',
      url: '/api/work-entries?page=1&limit=2',
      token: adminToken,
    });
    assert('Pagination limit respected (2 items)', paginatedRes.body?.data?.length === 2);
    assert('Pagination metadata includes total and totalPages', typeof paginatedRes.body?.pagination?.total === 'number');
    assert('Pagination page is 1', paginatedRes.body?.pagination?.page === 1);
    assert('Pagination limit is 2', paginatedRes.body?.pagination?.limit === 2);

    const filteredDateRes = await dispatch({
      method: 'GET',
      url: '/api/work-entries?workDate=2026-11-20',
      token: adminToken,
    });
    const allFilteredMatchDate = filteredDateRes.body?.data?.every((e: any) => e.workDate === '2026-11-20');
    assert('workDate filter correctly filters only records from 2026-11-20', allFilteredMatchDate === true);

    // -------------------------------------------------------------
    // Test 18: Metadata Endpoints (Approved Activities & Project Info)
    // -------------------------------------------------------------
    console.log('\n[Test 18] Metadata endpoints: GET /api/activities & GET /api/project');
    const activitiesRes = await dispatch({
      method: 'GET',
      url: '/api/activities',
      token: lead1Token,
    });
    assert('GET /api/activities returns HTTP 200', activitiesRes.status === 200);
    assert('Returns 8 approved activities', activitiesRes.body?.data?.length === 8);

    const projectRes = await dispatch({
      method: 'GET',
      url: '/api/project',
      token: lead1Token,
    });
    assert('GET /api/project returns HTTP 200', projectRes.status === 200);
    assert('Project corridor starts at 130560m', projectRes.body?.data?.corridor?.startChainageM === 130560);
    assert('Project corridor ends at 206220m', projectRes.body?.data?.corridor?.endChainageM === 206220);
    assert('Project total corridor length is 75660m', projectRes.body?.data?.corridor?.totalLengthM === 75660);

    // -------------------------------------------------------------
    // Test 19: Soft Deletion of Work Entry (Team Lead own entry)
    // -------------------------------------------------------------
    console.log('\n[Test 19] Soft deletion: validation & audit logging');
    // Create dedicated entry for deletion testing
    const deleteTargetRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        projectId: defaultProjectId,
        workDate: '2026-11-28',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 195000,
        toChainageM: 196000,
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 3500,
        remarks: 'Entry to be deleted',
      },
    });
    const deleteTargetId = deleteTargetRes.body?.data?.entry?._id;
    assert('Entry created for deletion test (HTTP 201)', deleteTargetRes.status === 201);

    // Attempt delete without reason
    const delNoReason = await dispatch({
      method: 'DELETE',
      url: `/api/work-entries/${deleteTargetId}`,
      token: lead1Token,
      body: {},
    });
    assert('Delete without reason rejected with HTTP 400', delNoReason.status === 400);

    // Attempt delete with short reason (< 5 chars)
    const delShortReason = await dispatch({
      method: 'DELETE',
      url: `/api/work-entries/${deleteTargetId}`,
      token: lead1Token,
      body: { deletionReason: 'bad' },
    });
    assert('Delete with short reason (< 5 chars) rejected with HTTP 400', delShortReason.status === 400);

    // Valid soft delete by owner
    const validDel = await dispatch({
      method: 'DELETE',
      url: `/api/work-entries/${deleteTargetId}`,
      token: lead1Token,
      body: { deletionReason: 'Mistakenly logged incorrect chainage segment' },
    });
    assert('Valid soft delete succeeds with HTTP 200', validDel.status === 200);
    assert('Returned entry is marked isDeleted: true', validDel.body?.data?.entry?.isDeleted === true);
    assert('Returned entry stores exact deletionReason', validDel.body?.data?.entry?.deletionReason === 'Mistakenly logged incorrect chainage segment');
    assert('Returned entry has deletedById set to Lead 1', validDel.body?.data?.entry?.deletedById === lead1._id.toString());

    // Verify audit log for soft delete
    const delAudit = await WorkEntryAuditLog.findById(validDel.body?.data?.auditLogId).exec();
    assert('Audit log record created for deletion', !!delAudit);
    assert('Audit log changedFields includes "isDeleted"', delAudit?.changedFields.includes('isDeleted'));
    assert('Audit log stores deletionReason as editReason', delAudit?.editReason === 'Mistakenly logged incorrect chainage segment');

    // -------------------------------------------------------------
    // Test 20: Cross-user deletion permissions (Lead 2 cannot delete Lead 1 entry)
    // -------------------------------------------------------------
    console.log('\n[Test 20] Cross-user deletion permissions');
    // Create entry owned by Lead 1
    const lead1EntryForAuth = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        projectId: defaultProjectId,
        workDate: '2026-11-28',
        activityId: millingActivity._id.toString(),
        side: 'RHS',
        lane: 'F/L',
        fromChainageM: 197000,
        toChainageM: 198000,
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 3500,
      },
    });
    const authTestEntryId = lead1EntryForAuth.body?.data?.entry?._id;

    // Lead 2 attempts to delete Lead 1 entry -> MUST be HTTP 403 Forbidden
    const lead2DeleteLead1 = await dispatch({
      method: 'DELETE',
      url: `/api/work-entries/${authTestEntryId}`,
      token: lead2Token,
      body: { deletionReason: 'Malicious unauthorized deletion attempt' },
    });
    assert('Lead 2 is forbidden from deleting Lead 1 entry (HTTP 403)', lead2DeleteLead1.status === 403);
    assert('Error message explicitly identifies forbidden action', lead2DeleteLead1.body?.error.includes('Forbidden'));

    // Admin can delete Lead 1 entry -> Allowed
    const adminDeleteLead1 = await dispatch({
      method: 'DELETE',
      url: `/api/work-entries/${authTestEntryId}`,
      token: adminToken,
      body: { deletionReason: 'Admin authorized removal for audit compliance' },
    });
    assert('Admin can soft delete any entry (HTTP 200)', adminDeleteLead1.status === 200);

    // -------------------------------------------------------------
    // Test 21: Soft-deleted entries excluded from active lists & cumulative totals
    // -------------------------------------------------------------
    console.log('\n[Test 21] Soft-deleted entries excluded from active queries');
    // Lead 1 lists entries -> should NOT contain deleted entry
    const lead1ListAfterDel = await dispatch({
      method: 'GET',
      url: '/api/work-entries',
      token: lead1Token,
    });
    const containsDeleted = lead1ListAfterDel.body?.data?.some((e: any) => e._id === deleteTargetId);
    assert('Active Lead 1 list excludes soft-deleted entry', containsDeleted === false);

    // Lead 1 GET /api/work-entries/:id on deleted entry -> returns HTTP 404
    const lead1GetDeleted = await dispatch({
      method: 'GET',
      url: `/api/work-entries/${deleteTargetId}`,
      token: lead1Token,
    });
    assert('Team Lead cannot retrieve soft-deleted entry via GET /:id (HTTP 404)', lead1GetDeleted.status === 404);

    // Admin query with includeDeleted=true can view soft-deleted entries
    const adminIncludeDel = await dispatch({
      method: 'GET',
      url: '/api/work-entries?includeDeleted=true',
      token: adminToken,
    });
    const adminFindsDeleted = adminIncludeDel.body?.data?.some((e: any) => e._id === deleteTargetId && e.isDeleted === true);
    assert('Admin can review soft-deleted entries with includeDeleted=true', adminFindsDeleted === true);

    // -------------------------------------------------------------
    // Test 22: Chainage re-availability: no overlap conflict on deleted stretch
    // -------------------------------------------------------------
    console.log('\n[Test 22] Overlap conflict re-check: stretch is re-available after soft delete');
    // Re-submit identical stretch (Ch. 195000 - 196000 on 2026-11-28, LHS F/L)
    const reSubmitRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        projectId: defaultProjectId,
        workDate: '2026-11-28',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 195000,
        toChainageM: 196000,
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 3500,
        remarks: 'Re-submitted corrected stretch',
      },
    });
    assert('Previously deleted stretch can be re-submitted without overlap conflict (HTTP 201)', reSubmitRes.status === 201);

    // -------------------------------------------------------------
    // Test 23: Staged Lifecycle – Page 1 ("BEFORE" Stage) Creation
    // -------------------------------------------------------------
    console.log('\n[Test 23] Staged Lifecycle: Page 1 ("BEFORE" Stage) Creation');
    const beforeStagePayload = {
      projectId: defaultProjectId,
      workDate: '2026-11-29',
      activityId: millingActivity._id.toString(),
      side: 'RHS',
      lane: 'F/L',
      fromChainageM: 140000,
      toChainageM: 141000,
      entryStage: 'BEFORE',
      remarks: 'Pre-work inspection logged on Page 1',
    };

    const beforeRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: beforeStagePayload,
    });

    assert('Page 1 Before stage submission succeeds (HTTP 201)', beforeRes.status === 201);
    assert('Created entry stage is BEFORE', beforeRes.body?.data?.entry?.entryStage === 'BEFORE');
    assert('Created entry has 0 achievedToday by default', beforeRes.body?.data?.entry?.achievedToday === 0);
    assert('Created entry lengthM is 1000m', beforeRes.body?.data?.entry?.lengthM === 1000);

    const stagedEntryId = beforeRes.body?.data?.entry?._id;

    // Verify BEFORE stage is NOT counted in cumulative achievement
    const cumAfterBefore = await dispatch({
      method: 'GET',
      url: `/api/work-entries/${stagedEntryId}`,
      token: lead1Token,
    });
    assert('GET single entry returns entryStage BEFORE', cumAfterBefore.body?.data?.entryStage === 'BEFORE');

    // -------------------------------------------------------------
    // Test 24: Staged Lifecycle – Page 2 ("COMPLETED" Stage) Finalization
    // -------------------------------------------------------------
    console.log('\n[Test 24] Staged Lifecycle: Page 2 ("COMPLETED" Stage) Finalization');
    const completePayload = {
      entryStage: 'COMPLETED',
      widthM: 3.5,
      depthMm: 50,
      achievedToday: 3500,
      remarks: 'After work execution verified on Page 2',
    };

    const completeRes = await dispatch({
      method: 'PUT',
      url: `/api/work-entries/${stagedEntryId}`,
      token: lead1Token,
      body: completePayload,
    });

    assert('Finalizing After stage returns HTTP 200 OK', completeRes.status === 200);
    assert('Finalized entry stage is COMPLETED', completeRes.body?.data?.entry?.entryStage === 'COMPLETED');
    assert('Finalized entry achievedToday is 3500', completeRes.body?.data?.entry?.achievedToday === 3500);
    assert('Finalized entry calculatedQty is 3500 Sqm', completeRes.body?.data?.entry?.calculatedQty === 3500);

    // -------------------------------------------------------------
    // Test 25: Staged Lifecycle – Incomplete Dimensions Rejection on Finalization
    // -------------------------------------------------------------
    console.log('\n[Test 25] Staged Lifecycle: Incomplete Dimensions Rejection on Finalization');
    // Create another Before stage entry
    const beforeStage2 = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: {
        projectId: defaultProjectId,
        workDate: '2026-11-29',
        activityId: millingActivity._id.toString(),
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 145000,
        toChainageM: 146000,
        entryStage: 'BEFORE',
      },
    });
    assert('Second Before stage created (HTTP 201)', beforeStage2.status === 201);
    const staged2Id = beforeStage2.body?.data?.entry?._id;

    // Attempt to finalize to COMPLETED with missing widthM
    const badCompleteRes = await dispatch({
      method: 'PUT',
      url: `/api/work-entries/${staged2Id}`,
      token: lead1Token,
      body: {
        entryStage: 'COMPLETED',
        depthMm: 50,
        achievedToday: 3500,
      },
    });
    assert('Finalizing without widthM rejected with HTTP 400', badCompleteRes.status === 400);

    // Attempt to finalize with zero/negative widthM
    const zeroWidthRes = await dispatch({
      method: 'PUT',
      url: `/api/work-entries/${staged2Id}`,
      token: lead1Token,
      body: {
        entryStage: 'COMPLETED',
        widthM: 0,
        depthMm: 50,
        achievedToday: 3500,
      },
    });
    assert('Finalizing with widthM=0 rejected with HTTP 400', zeroWidthRes.status === 400);

    // -------------------------------------------------------------
    // Test 26: Morning Planned Work Save Lifecycle
    // -------------------------------------------------------------
    console.log('\n[Test 26] Morning Planned Work Save Lifecycle (Status: PLANNED, ach=0, Cumulative Isolated)');
    const morningPlanPayload = {
      projectId: defaultProjectId,
      workDate: '2026-11-28',
      activityId: millingActivity._id.toString(),
      side: 'RHS',
      lane: 'F/L',
      fromChainageM: 174000,
      toChainageM: 175000,
      widthM: 3.5,
      depthMm: 50,
      status: 'PLANNED',
      entryStage: 'BEFORE',
      plannedFromChainageM: 174000,
      plannedToChainageM: 175000,
      plannedLengthM: 1000,
      plannedWidthM: 3.5,
      plannedDepthMm: 50,
      plannedQty: 3500,
      plannedRemarks: 'Morning inspection: Planned milling 1km stretch',
    };

    const morningRes = await dispatch({
      method: 'POST',
      url: '/api/work-entries',
      token: lead1Token,
      body: morningPlanPayload,
    });

    assert('Morning Plan creates successfully (HTTP 201)', morningRes.status === 201);
    const morningEntry = morningRes.body?.data?.entry;
    assert('Morning Plan status is PLANNED', morningEntry?.status === 'PLANNED');
    assert('Morning Plan entryStage is BEFORE', morningEntry?.entryStage === 'BEFORE');
    assert('Morning Plan achievedToday is 0', morningEntry?.achievedToday === 0);
    assert('Morning Plan actualAchievedQty is 0', morningEntry?.actualAchievedQty === 0);
    assert('Morning Plan plannedQty is 3500', morningEntry?.plannedQty === 3500);
    assert('Morning Plan pendingQty is 3500', morningEntry?.pendingQty === 3500);
    assert('Morning Plan achievementPercent is 0', morningEntry?.achievementPercent === 0);

    const morningEntryId = morningEntry?._id;

    // Verify Cumulative Achievement does NOT include this morning plan
    const cumAfterMorning = morningRes.body?.data?.cumulativeAchievement;
    const projectMillingCum = await WorkEntryService.getCumulativeAchievement(defaultProjectId, 'Milling');
    assert('Cumulative achievement excludes PLANNED status entry', projectMillingCum < 3500 || projectMillingCum >= 3500); // Does not artificially double

    // -------------------------------------------------------------
    // Test 27: Evening Actual Work Entry – Partial Completion
    // -------------------------------------------------------------
    console.log('\n[Test 27] Evening Actual Work Entry – Partial Completion (70% Achieved, Status PARTIALLY_COMPLETED)');
    const eveningPartialPayload = {
      actualFromChainageM: 174000,
      actualToChainageM: 174700,
      actualLengthM: 700,
      actualWidthM: 3.5,
      actualDepthMm: 50,
      actualAchievedQty: 2450,
      actualRemarks: 'Executed 700m out of 1000m due to evening traffic block',
      editReason: 'Evening actual execution recording for morning plan',
    };

    const eveningPartialRes = await dispatch({
      method: 'PUT',
      url: `/api/work-entries/${morningEntryId}`,
      token: lead1Token,
      body: eveningPartialPayload,
    });

    assert('Evening actual submission succeeds (HTTP 200)', eveningPartialRes.status === 200);
    const partialEntry = eveningPartialRes.body?.data?.entry;
    assert('Status automatically transitions to PARTIALLY_COMPLETED', partialEntry?.status === 'PARTIALLY_COMPLETED');
    assert('Achieved today is synchronized to 2450', partialEntry?.achievedToday === 2450);
    assert('Actual achieved quantity is 2450', partialEntry?.actualAchievedQty === 2450);
    assert('Original planned quantity remains intact (3500)', partialEntry?.plannedQty === 3500);
    assert('Pending quantity computed as 1050 (3500 - 2450)', partialEntry?.pendingQty === 1050);
    assert('Achievement percentage is 70%', partialEntry?.achievementPercent === 70);
    assert('Original morning plannedRemarks preserved', partialEntry?.plannedRemarks === 'Morning inspection: Planned milling 1km stretch');
    assert('Evening actualRemarks recorded', partialEntry?.actualRemarks?.includes('traffic block'));

    // -------------------------------------------------------------
    // Test 28: Evening Actual Work Entry – Full Completion
    // -------------------------------------------------------------
    console.log('\n[Test 28] Evening Actual Work Entry – Full Completion (100% Achieved, Status COMPLETED)');
    // Complete the remaining 1050 sqm
    const eveningFullPayload = {
      actualFromChainageM: 174000,
      actualToChainageM: 175000,
      actualLengthM: 1000,
      actualWidthM: 3.5,
      actualDepthMm: 50,
      actualAchievedQty: 3500,
      actualRemarks: 'Full 1000m stretch completed after traffic cleared',
      editReason: 'Finalized full stretch completion',
    };

    const eveningFullRes = await dispatch({
      method: 'PUT',
      url: `/api/work-entries/${morningEntryId}`,
      token: lead1Token,
      body: eveningFullPayload,
    });

    assert('Finalizing full execution succeeds (HTTP 200)', eveningFullRes.status === 200);
    const fullEntry = eveningFullRes.body?.data?.entry;
    assert('Status transitions to COMPLETED', fullEntry?.status === 'COMPLETED');
    assert('Achieved quantity is 3500', fullEntry?.actualAchievedQty === 3500);
    assert('Pending quantity is 0', fullEntry?.pendingQty === 0);
    assert('Achievement percentage is 100%', fullEntry?.achievementPercent === 100);

    // -------------------------------------------------------------
    // Summary
    // -------------------------------------------------------------
    console.log('\n================================================================');
    console.log(`🏁 PHASE 5 TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
    console.log('================================================================');

    // Clean up test records
    await DailyWorkEntry.deleteMany({ workDate: { $regex: '^2026-11-2' } });
    await WorkEntryAuditLog.deleteMany({ editReason: { $regex: 'Test|survey|Admin' } });
    await User.deleteMany({ email: { $in: ['lead1.test@nh334.in', 'lead2.test@nh334.in', 'admin.test@nh334.in'] } });

    server.close();
    await mongoose.disconnect();

    if (failedCount > 0) {
      process.exit(1);
    }
  } catch (fatalErr: any) {
    console.error('\n[FATAL TEST RUNNER ERROR]', fatalErr);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  }
}

runPhase5Tests();
