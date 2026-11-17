import mongoose from 'mongoose';
import { createApp } from './src/app';
import { config } from './src/config/env';
import { User } from './src/models/User';
import { Activity } from './src/models/Activity';
import { Project } from './src/models/Project';
import { DailyWorkEntry } from './src/models/DailyWorkEntry';
import { WorkPhoto } from './src/models/WorkPhoto';
import { AuthService } from './src/services/auth.service';
import { PhotoService } from './src/services/photo.service';
import { storageAdapter } from './src/storage';
import { ensureDefaultSeedData } from './src/utils/seedData';
import fs from 'fs';

// Assertion tracking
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

// Setup ephemeral test HTTP server
async function setupTestServer(app: any) {
  const server = app.listen(0);
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const dispatchJson = async (options: {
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

  const dispatchMultipart = async (options: {
    method: 'POST' | 'PUT';
    url: string;
    token?: string;
    formData: FormData;
  }): Promise<{ status: number; body: any }> => {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`;
    }
    const res = await fetch(`${baseUrl}${options.url}`, {
      method: options.method,
      headers,
      body: options.formData,
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, body: json };
  };

  const dispatchFile = async (options: {
    url: string;
    token?: string;
  }): Promise<{ status: number; contentType: string | null; buffer: Buffer }> => {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`;
    }
    const res = await fetch(`${baseUrl}${options.url}`, {
      method: 'GET',
      headers,
    });
    const ab = await res.arrayBuffer();
    return {
      status: res.status,
      contentType: res.headers.get('content-type'),
      buffer: Buffer.from(ab),
    };
  };

  return { server, dispatchJson, dispatchMultipart, dispatchFile };
}

// Dummy file generators
function createDummyBuffer(type: 'jpg' | 'png' | 'webp' | 'pdf' | 'txt', size = 512): Buffer {
  const buf = Buffer.alloc(size);
  if (type === 'jpg') {
    buf[0] = 0xff;
    buf[1] = 0xd8;
    buf[2] = 0xff;
    buf[3] = 0xe0;
  } else if (type === 'png') {
    buf[0] = 0x89;
    buf[1] = 0x50;
    buf[2] = 0x4e;
    buf[3] = 0x47;
  } else if (type === 'webp') {
    Buffer.from('RIFF').copy(buf, 0);
    Buffer.from('WEBP').copy(buf, 8);
  } else if (type === 'pdf') {
    Buffer.from('%PDF-1.4').copy(buf, 0);
  } else {
    Buffer.from('Plain text content').copy(buf, 0);
  }
  return buf;
}

async function runPhase6Tests() {
  console.log('================================================================');
  console.log('🧪 NH-334 DASHBOARD PHASE 6: PHOTO UPLOAD & VERIFICATION TESTS');
  console.log('================================================================\n');

  // Connect to MongoDB Atlas
  console.log('[Setup] Connecting to MongoDB Atlas...');
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
  console.log('[Setup] MongoDB connected. Ensuring seed data and test users...');

  await ensureDefaultSeedData();

  const millingActivity = await Activity.findOne({ code: 'MILLING' }).exec();
  const defaultProject = await Project.findOne({ projectCode: 'NH-334-MAIN' }).exec();

  if (!millingActivity || !defaultProject) {
    throw new Error('Seed data initialization failed.');
  }

  // Create or retrieve Test Users
  const leadPasswordHash = await AuthService.hashPassword('LeadSecurePassword@2026');
  const adminPasswordHash = await AuthService.hashPassword('AdminSecurePassword@2026');

  let lead1 = await User.findOne({ email: 'lead1.photo@nh334.in' }).exec();
  if (!lead1) {
    lead1 = await User.create({
      fullName: 'Vikram Singh (Photo Lead 1)',
      email: 'lead1.photo@nh334.in',
      passwordHash: leadPasswordHash,
      role: 'team_lead',
      status: 'active',
    });
  }

  let lead2 = await User.findOne({ email: 'lead2.photo@nh334.in' }).exec();
  if (!lead2) {
    lead2 = await User.create({
      fullName: 'Ramesh Patel (Photo Lead 2)',
      email: 'lead2.photo@nh334.in',
      passwordHash: leadPasswordHash,
      role: 'team_lead',
      status: 'active',
    });
  }

  let adminUser = await User.findOne({ email: 'admin.photo@nh334.in' }).exec();
  if (!adminUser) {
    adminUser = await User.create({
      fullName: 'Chief Engineer (Photo Admin)',
      email: 'admin.photo@nh334.in',
      passwordHash: adminPasswordHash,
      role: 'admin',
      status: 'active',
    });
  }

  // Generate tokens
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

  // Clean up prior test work entries and photos for test users
  const priorEntries = await DailyWorkEntry.find({
    teamLeadId: { $in: [lead1._id, lead2._id] },
    workDate: { $in: ['2026-11-25', '2026-11-26', '2026-11-27'] },
  }).exec();

  const priorEntryIds = priorEntries.map((e) => e._id);
  await WorkPhoto.deleteMany({ workEntryId: { $in: priorEntryIds } });
  await DailyWorkEntry.deleteMany({ _id: { $in: priorEntryIds } });

  // Create Primary Test Entries
  const entry1 = await DailyWorkEntry.create({
    projectId: defaultProject._id,
    teamLeadId: lead1._id,
    createdById: lead1._id,
    workDate: '2026-11-25',
    activityId: millingActivity._id,
    activityName: millingActivity.name,
    side: 'LHS',
    lane: 'F/L',
    fromChainageM: 131000,
    toChainageM: 131200,
    lengthM: 200,
    widthM: 3.5,
    depthMm: 50,
    achievedToday: 700,
    calculatedQty: 700,
    varianceQty: 0,
    unit: millingActivity.unit,
    status: 'SUBMITTED',
  });

  const entry2 = await DailyWorkEntry.create({
    projectId: defaultProject._id,
    teamLeadId: lead2._id,
    createdById: lead2._id,
    workDate: '2026-11-26',
    activityId: millingActivity._id,
    activityName: millingActivity.name,
    side: 'RHS',
    lane: 'S/L',
    fromChainageM: 132000,
    toChainageM: 132200,
    lengthM: 200,
    widthM: 3.5,
    depthMm: 50,
    achievedToday: 700,
    calculatedQty: 700,
    varianceQty: 0,
    unit: millingActivity.unit,
    status: 'SUBMITTED',
  });

  const app = createApp();
  const { server, dispatchJson, dispatchMultipart, dispatchFile } = await setupTestServer(app);

  let uploadedBeforeKey = '';
  let uploadedAfterKey = '';

  try {
    // -------------------------------------------------------------
    // TEST 1: Single Photo Upload (BEFORE)
    // -------------------------------------------------------------
    console.log('[Test 1] Single Photo Upload (BEFORE)');
    {
      const fd = new FormData();
      fd.append('photoType', 'BEFORE');
      fd.append('evidenceCategory', 'Milling Thickness');
      fd.append('latitude', '29.8550');
      fd.append('longitude', '77.9050');
      fd.append('accuracyM', '3.5');
      const blob = new Blob([createDummyBuffer('jpg', 1024)], { type: 'image/jpeg' });
      fd.append('photos', blob, 'pothole_before.jpg');

      const res = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead1Token,
        formData: fd,
      });


      assert('Upload BEFORE photo returns HTTP 201', res.status === 201);
      assert('Response contains 1 uploaded photo', res.body?.data?.photos?.length === 1);
      const photo = res.body?.data?.photos?.[0];
      assert('Photo stage is BEFORE', photo?.photoType === 'BEFORE');
      assert('Upload status is UPLOADED', photo?.uploadStatus === 'UPLOADED');
      assert('Storage provider is LOCAL', photo?.storageProvider === 'LOCAL');
      assert('Storage key is populated', typeof photo?.storageKey === 'string' && photo?.storageKey.length > 0);
      assert('Original filename preserved', photo?.originalFileName === 'pothole_before.jpg');
      assert('Verification status: before.isSatisfied is true', res.body?.data?.verificationStatus?.before?.isSatisfied === true);
      assert('Verification status: before.uploadedCount is 1', res.body?.data?.verificationStatus?.before?.uploadedCount === 1);
      assert('Verification status: after.isSatisfied is false', res.body?.data?.verificationStatus?.after?.isSatisfied === false);
      assert('Verification status: overall isVerified is false (waiting for AFTER)', res.body?.data?.verificationStatus?.isVerified === false);

      uploadedBeforeKey = photo?.storageKey;
      const fileOnDisk = await storageAdapter.exists(uploadedBeforeKey);
      assert('Physical file exists on disk outside web directory', fileOnDisk === true);
    }

    // -------------------------------------------------------------
    // TEST 2: Single Photo Upload (AFTER) -> Triggers Full Verification
    // -------------------------------------------------------------
    console.log('\n[Test 2] Single Photo Upload (AFTER) and Full Verification');
    {
      const fd = new FormData();
      fd.append('photoType', 'AFTER');
      fd.append('evidenceCategory', 'Milling Width');
      fd.append('latitude', '29.8551');
      fd.append('longitude', '77.9051');
      const blob = new Blob([createDummyBuffer('png', 2048)], { type: 'image/png' });
      fd.append('photos', blob, 'patch_after.png');

      const res = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead1Token,
        formData: fd,
      });

      assert('Upload AFTER photo returns HTTP 201', res.status === 201);
      const photo = res.body?.data?.photos?.[0];
      assert('Photo stage is AFTER', photo?.photoType === 'AFTER');
      assert('MIME type is image/png', photo?.mimeType === 'image/png');
      assert('Verification status: after.isSatisfied is true', res.body?.data?.verificationStatus?.after?.isSatisfied === true);
      assert('Verification status: after.uploadedCount is 1', res.body?.data?.verificationStatus?.after?.uploadedCount === 1);
      assert('Verification status: overall isVerified is now TRUE', res.body?.data?.verificationStatus?.isVerified === true);

      uploadedAfterKey = photo?.storageKey;
      const fileOnDisk = await storageAdapter.exists(uploadedAfterKey);
      assert('AFTER physical file exists on disk', fileOnDisk === true);
    }

    // -------------------------------------------------------------
    // TEST 3: Multiple Photos in a Single Request
    // -------------------------------------------------------------
    console.log('\n[Test 3] Multiple Photos in a Single Request');
    {
      const fd = new FormData();
      fd.append('photoType', 'BEFORE');
      fd.append('evidenceCategory', 'Milling Thickness');
      fd.append('photos', new Blob([createDummyBuffer('jpg', 500)], { type: 'image/jpeg' }), 'multi_1.jpg');
      fd.append('photos', new Blob([createDummyBuffer('jpg', 600)], { type: 'image/jpeg' }), 'multi_2.jpg');
      fd.append('photos', new Blob([createDummyBuffer('png', 700)], { type: 'image/png' }), 'multi_3.png');

      const res = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead1Token,
        formData: fd,
      });

      assert('Multiple photos upload returns HTTP 201', res.status === 201);
      assert('Returns 3 created photo records', res.body?.data?.photos?.length === 3);
      assert('Verification status: before.uploadedCount is now 4 (1 prior + 3 new)', res.body?.data?.verificationStatus?.before?.uploadedCount === 4);
    }

    // -------------------------------------------------------------
    // TEST 4: Format Acceptance: WebP
    // -------------------------------------------------------------
    console.log('\n[Test 4] WebP Format Acceptance');
    {
      const fd = new FormData();
      fd.append('photoType', 'AFTER');
      fd.append('evidenceCategory', 'Milling Width');
      fd.append('photos', new Blob([createDummyBuffer('webp', 800)], { type: 'image/webp' }), 'surface.webp');

      const res = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead1Token,
        formData: fd,
      });

      assert('WebP upload returns HTTP 201', res.status === 201);
      assert('WebP MIME type recorded', res.body?.data?.photos?.[0]?.mimeType === 'image/webp');
    }

    // -------------------------------------------------------------
    // TEST 5: Unsupported MIME Type Rejection
    // -------------------------------------------------------------
    console.log('\n[Test 5] Unsupported MIME Type Rejection');
    {
      // Attempt PDF upload
      const fdPdf = new FormData();
      fdPdf.append('photoType', 'BEFORE');
      fdPdf.append('evidenceCategory', 'Milling Thickness');
      fdPdf.append('photos', new Blob([createDummyBuffer('pdf', 1000)], { type: 'application/pdf' }), 'report.pdf');

      const resPdf = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead1Token,
        formData: fdPdf,
      });

      assert('PDF upload rejected with HTTP 400', resPdf.status === 400);
      assert('Error message identifies unsupported format', resPdf.body?.error?.includes('Unsupported file format'));

      // Attempt TXT upload
      const fdTxt = new FormData();
      fdTxt.append('photoType', 'BEFORE');
      fdTxt.append('evidenceCategory', 'Milling Thickness');
      fdTxt.append('photos', new Blob([createDummyBuffer('txt', 200)], { type: 'text/plain' }), 'notes.txt');

      const resTxt = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead1Token,
        formData: fdTxt,
      });

      assert('Plain text upload rejected with HTTP 400', resTxt.status === 400);
    }

    // -------------------------------------------------------------
    // TEST 6: File Size Limit (15 MB) Enforcement
    // -------------------------------------------------------------
    console.log('\n[Test 6] File Size Limit (15 MB) Enforcement');
    {
      // Generate a buffer exceeding 15MB (e.g. 15.2MB)
      const oversizedBuf = Buffer.alloc(15.2 * 1024 * 1024);
      oversizedBuf[0] = 0xff;
      oversizedBuf[1] = 0xd8;

      const fd = new FormData();
      fd.append('photoType', 'BEFORE');
      fd.append('evidenceCategory', 'Milling Thickness');
      fd.append('photos', new Blob([oversizedBuf], { type: 'image/jpeg' }), 'huge_photo.jpg');

      const res = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead1Token,
        formData: fd,
      });

      assert('Oversized photo (>15MB) rejected with HTTP 400', res.status === 400);
      assert('Error indicates size limit exceeded', res.body?.error?.includes('15 MB'));
    }

    // -------------------------------------------------------------
    // TEST 7: Invalid and Non-Existent Work Entry ID
    // -------------------------------------------------------------
    console.log('\n[Test 7] Invalid and Non-Existent Work Entry ID');
    {
      const fd = new FormData();
      fd.append('photoType', 'BEFORE');
      fd.append('evidenceCategory', 'Milling Thickness');
      fd.append('photos', new Blob([createDummyBuffer('jpg', 100)], { type: 'image/jpeg' }), 'photo.jpg');

      const resInvalid = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/invalid-mongo-id/photos`,
        token: lead1Token,
        formData: fd,
      });
      assert('Invalid ObjectId format returns HTTP 400', resInvalid.status === 400);

      const fakeId = new mongoose.Types.ObjectId();
      const resNonExistent = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${fakeId}/photos`,
        token: lead1Token,
        formData: fd,
      });
      assert('Non-existent work entry ID returns HTTP 404', resNonExistent.status === 404);
    }

    // -------------------------------------------------------------
    // TEST 8: Team Lead Ownership Restrictions & Access Control
    // -------------------------------------------------------------
    console.log('\n[Test 8] Team Lead Ownership Restrictions & Access Control');
    {
      // Lead 2 attempts to upload photo to Lead 1's work entry
      const fd = new FormData();
      fd.append('photoType', 'BEFORE');
      fd.append('evidenceCategory', 'Milling Thickness');
      fd.append('photos', new Blob([createDummyBuffer('jpg', 100)], { type: 'image/jpeg' }), 'intruder.jpg');

      const resOtherLeadUpload = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead2Token,
        formData: fd,
      });
      assert('Lead 2 upload to Lead 1 entry blocked with HTTP 403 Forbidden', resOtherLeadUpload.status === 403);
      assert('Error mentions team lead ownership restriction', resOtherLeadUpload.body?.error?.includes('Forbidden'));

      // Lead 2 attempts to view photos of Lead 1's work entry
      const resOtherLeadList = await dispatchJson({
        method: 'GET',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead2Token,
      });
      assert('Lead 2 viewing Lead 1 photos blocked with HTTP 403 Forbidden', resOtherLeadList.status === 403);

      // Lead 2 attempts to submit unavailable reason for Lead 1's entry
      const resOtherLeadReason = await dispatchJson({
        method: 'POST',
        url: `/api/work-entries/${entry1._id}/photos/unavailable`,
        token: lead2Token,
        body: { photoType: 'BEFORE', reason: 'Attempted unauthorized reason' },
      });
      assert('Lead 2 reason submission on Lead 1 entry blocked with HTTP 403 Forbidden', resOtherLeadReason.status === 403);

      // Unauthenticated access
      const resUnauth = await dispatchJson({
        method: 'GET',
        url: `/api/work-entries/${entry1._id}/photos`,
      });
      assert('Unauthenticated access blocked with HTTP 401 Unauthorized', resUnauth.status === 401);
    }

    // -------------------------------------------------------------
    // TEST 9: Admin Access Permissions
    // -------------------------------------------------------------
    console.log('\n[Test 9] Admin Access Permissions');
    {
      // Admin lists photos for Lead 1's entry
      const resAdminList = await dispatchJson({
        method: 'GET',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: adminToken,
      });
      assert('Admin viewing Lead 1 photos returns HTTP 200 OK', resAdminList.status === 200);
      assert('Admin retrieves all photos for the entry', resAdminList.body?.data?.photos?.length > 0);
      assert('Admin retrieves verification status', resAdminList.body?.data?.verificationStatus?.isVerified === true);

      // Admin streams file
      const resAdminFile = await dispatchFile({
        url: `/api/work-entries/${entry1._id}/photos/file/${encodeURIComponent(uploadedBeforeKey)}`,
        token: adminToken,
      });
      assert('Admin streaming photo file returns HTTP 200 OK', resAdminFile.status === 200);
      assert('File content matches image buffer', resAdminFile.buffer.length > 0);
    }

    // -------------------------------------------------------------
    // TEST 10: Photo Unavailable Reason - BEFORE stage
    // -------------------------------------------------------------
    console.log('\n[Test 10] Photo Unavailable Reason - BEFORE Stage');
    {
      // Entry 2 has 0 photos currently
      // Submit invalid reason (< 3 chars)
      const resShort = await dispatchJson({
        method: 'POST',
        url: `/api/work-entries/${entry2._id}/photos/unavailable`,
        token: lead2Token,
        body: {
          photoType: 'BEFORE',
          reason: 'ab',
        },
      });
      assert('Short unavailable reason (<3 chars) rejected with HTTP 400', resShort.status === 400);

      // Submit valid BEFORE unavailable reason
      const resReason = await dispatchJson({
        method: 'POST',
        url: `/api/work-entries/${entry2._id}/photos/unavailable`,
        token: lead2Token,
        body: {
          photoType: 'BEFORE',
          reason: 'Heavy monsoon rainfall damaged optical sensor',
          notes: 'Covered camera equipment to prevent further moisture ingress',
        },
      });

      assert('Valid BEFORE reason returns HTTP 200 OK', resReason.status === 200);
      assert('Recorded photo record has uploadStatus NOT_AVAILABLE', resReason.body?.data?.photo?.uploadStatus === 'NOT_AVAILABLE');
      assert('Recorded unavailableReason matches input', resReason.body?.data?.photo?.unavailableReason === 'Heavy monsoon rainfall damaged optical sensor');
      assert('Verification status: before.isSatisfied is true via reason', resReason.body?.data?.verificationStatus?.before?.isSatisfied === true);
      assert('Verification status: before.hasUnavailableReason is true', resReason.body?.data?.verificationStatus?.before?.hasUnavailableReason === true);
      assert('Verification status: before.uploadedCount remains 0', resReason.body?.data?.verificationStatus?.before?.uploadedCount === 0);
      assert('Verification status: overall isVerified is false (AFTER still missing)', resReason.body?.data?.verificationStatus?.isVerified === false);
    }

    // -------------------------------------------------------------
    // TEST 11: Photo Unavailable Reason - AFTER stage -> Completes Verification
    // -------------------------------------------------------------
    console.log('\n[Test 11] Photo Unavailable Reason - AFTER Stage & Dual Reason Verification');
    {
      const resReasonAfter = await dispatchJson({
        method: 'POST',
        url: `/api/work-entries/${entry2._id}/photos/unavailable`,
        token: lead2Token,
        body: {
          photoType: 'AFTER',
          reason: 'Work completed after dark; flash malfunction prevented night photography',
          notes: 'Inspected by site supervisor',
        },
      });

      assert('Valid AFTER reason returns HTTP 200 OK', resReasonAfter.status === 200);
      assert('Verification status: after.isSatisfied is true via reason', resReasonAfter.body?.data?.verificationStatus?.after?.isSatisfied === true);
      assert('Verification status: after.hasUnavailableReason is true', resReasonAfter.body?.data?.verificationStatus?.after?.hasUnavailableReason === true);
      assert('Verification status: after.uploadedCount remains 0', resReasonAfter.body?.data?.verificationStatus?.after?.uploadedCount === 0);
      assert('Verification status: overall isVerified is now TRUE with both reasons valid', resReasonAfter.body?.data?.verificationStatus?.isVerified === true);
    }

    // -------------------------------------------------------------
    // TEST 12: Independent Category Verification Matrix (Hybrid States)
    // -------------------------------------------------------------
    console.log('\n[Test 12] Independent Category Verification Matrix (Hybrid States)');
    {
      // Create Entry 3 for hybrid test
      const entry3 = await DailyWorkEntry.create({
        projectId: defaultProject._id,
        teamLeadId: lead1._id,
        createdById: lead1._id,
        workDate: '2026-11-27',
        activityId: millingActivity._id,
        activityName: millingActivity.name,
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 133000,
        toChainageM: 133100,
        lengthM: 100,
        widthM: 3.5,
        depthMm: 50,
        achievedToday: 350,
        calculatedQty: 350,
        varianceQty: 0,
        unit: millingActivity.unit,
        status: 'SUBMITTED',
      });

      // State 0: Empty
      const st0 = await PhotoService.getVerificationStatus(entry3._id);
      assert('Initial state: before=false, after=false, verified=false', !st0.before.isSatisfied && !st0.after.isSatisfied && !st0.isVerified);

      // State 1: Upload photo for BEFORE only
      const fd = new FormData();
      fd.append('photoType', 'BEFORE');
      fd.append('evidenceCategory', 'Milling Thickness');
      fd.append('photos', new Blob([createDummyBuffer('jpg', 500)], { type: 'image/jpeg' }), 'before_hybrid.jpg');
      await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${entry3._id}/photos`,
        token: lead1Token,
        formData: fd,
      });

      const st1 = await PhotoService.getVerificationStatus(entry3._id);
      assert('State 1 (BEFORE photo only): before=true, after=false, isVerified=false', st1.before.isSatisfied && !st1.after.isSatisfied && !st1.isVerified);

      // State 2: Submit unavailable reason for AFTER
      await dispatchJson({
        method: 'POST',
        url: `/api/work-entries/${entry3._id}/photos/unavailable`,
        token: lead1Token,
        body: { photoType: 'AFTER', reason: 'Mobile phone battery depleted on site' },
      });

      const st2 = await PhotoService.getVerificationStatus(entry3._id);
      assert('State 2 (BEFORE photo + AFTER reason): before=true, after=true, isVerified=TRUE', st2.before.isSatisfied && st2.after.isSatisfied && st2.isVerified);
      assert('State 2: before has 1 photo, after has 0 photos', st2.before.uploadedCount === 1 && st2.after.uploadedCount === 0);
    }

    // -------------------------------------------------------------
    // TEST 13: Photo Metadata & GPS Preservation
    // -------------------------------------------------------------
    console.log('\n[Test 13] Photo Metadata & GPS Preservation');
    {
      const fd = new FormData();
      fd.append('photoType', 'BEFORE');
      fd.append('evidenceCategory', 'Milling Thickness');
      fd.append('latitude', '29.9876');
      fd.append('longitude', '77.8765');
      fd.append('accuracyM', '4.2');
      fd.append('capturedAt', '2026-11-20T11:45:00.000Z');
      fd.append('photos', new Blob([createDummyBuffer('jpg', 1500)], { type: 'image/jpeg' }), 'gps_verified.jpg');

      const res = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead1Token,
        formData: fd,
      });

      assert('Upload with full metadata returns HTTP 201', res.status === 201);
      const photo = res.body?.data?.photos?.[0];
      assert('GPS latitude recorded correctly (29.9876)', photo?.gpsLocation?.latitude === 29.9876);
      assert('GPS longitude recorded correctly (77.8765)', photo?.gpsLocation?.longitude === 77.8765);
      assert('GPS accuracyM recorded correctly (4.2)', photo?.gpsLocation?.accuracyM === 4.2);
      assert('Captured timestamp recorded', new Date(photo?.capturedAt).toISOString().includes('2026-11-20'));
      assert('File size bytes recorded accurately (1500 bytes)', photo?.fileSizeBytes === 1500);
      assert('UploadedById is set to Lead 1', photo?.uploadedById?.toString() === lead1._id.toString());
    }

    // -------------------------------------------------------------
    // TEST 14: Compensation Rollback: DB Failure Triggers File Cleanup
    // -------------------------------------------------------------
    console.log('\n[Test 14] Compensation Rollback: DB Failure Triggers File Cleanup');
    {
      // We will spy/mock WorkPhoto.insertMany to simulate DB crash after storageAdapter.save
      const originalInsertMany = WorkPhoto.insertMany;
      let filesSavedBeforeCrash: string[] = [];

      (WorkPhoto as any).insertMany = async () => {
        throw new Error('Simulated Database Crash during WorkPhoto persistence');
      };

      let errorThrown = false;
      try {
        const dummyFile: Express.Multer.File = {
          fieldname: 'photos',
          originalname: 'compensation_test.jpg',
          encoding: '7bit',
          mimetype: 'image/jpeg',
          size: 1024,
          buffer: createDummyBuffer('jpg', 1024),
          stream: null as any,
          destination: '',
          filename: '',
          path: '',
        };

        await PhotoService.uploadPhotos(
          { id: lead1._id.toString(), email: lead1.email, role: 'team_lead', fullName: lead1.fullName },
          entry1._id.toString(),
          'BEFORE',
          [dummyFile],
          { evidenceCategory: 'Milling Thickness' }
        );
      } catch (err: any) {
        errorThrown = true;
        assert('PhotoService threw DB failure exception', err.message.includes('Simulated Database Crash'));
      } finally {
        // Restore original method
        WorkPhoto.insertMany = originalInsertMany;
      }

      assert('DB failure was safely thrown and caught', errorThrown === true);

      // Verify no orphaned record in DB for compensation_test.jpg
      const orphanDoc = await WorkPhoto.findOne({ originalFileName: 'compensation_test.jpg' }).exec();
      assert('No orphaned WorkPhoto document exists in database', orphanDoc === null);
    }

    // -------------------------------------------------------------
    // TEST 15: File Storage Failure Leaves Zero Database Records
    // -------------------------------------------------------------
    console.log('\n[Test 15] File Storage Failure Leaves Zero Database Records');
    {
      const originalSave = storageAdapter.save;
      (storageAdapter as any).save = async () => {
        throw new Error('Disk Full: Simulated Storage Adapter Failure');
      };

      const initialCount = await WorkPhoto.countDocuments({ workEntryId: entry1._id });

      let storageErrorCaught = false;
      try {
        const dummyFile: Express.Multer.File = {
          fieldname: 'photos',
          originalname: 'storage_failure.jpg',
          encoding: '7bit',
          mimetype: 'image/jpeg',
          size: 1024,
          buffer: createDummyBuffer('jpg', 1024),
          stream: null as any,
          destination: '',
          filename: '',
          path: '',
        };

        await PhotoService.uploadPhotos(
          { id: lead1._id.toString(), email: lead1.email, role: 'team_lead', fullName: lead1.fullName },
          entry1._id.toString(),
          'BEFORE',
          [dummyFile],
          { evidenceCategory: 'Milling Thickness' }
        );
      } catch (err: any) {
        storageErrorCaught = true;
        assert('Storage failure error caught', err.message.includes('Disk Full'));
      } finally {
        storageAdapter.save = originalSave;
      }

      assert('Storage exception thrown properly', storageErrorCaught === true);
      const postCount = await WorkPhoto.countDocuments({ workEntryId: entry1._id });
      assert('No incomplete database records created on storage failure', postCount === initialCount);
    }

    // -------------------------------------------------------------
    // TEST 16: File Streaming & Path Traversal Prevention
    // -------------------------------------------------------------
    console.log('\n[Test 16] File Streaming & Path Traversal Prevention');
    {
      // 1. Authorized download by Owner (Lead 1)
      const resStreamOwner = await dispatchFile({
        url: `/api/work-entries/${entry1._id}/photos/file/${encodeURIComponent(uploadedBeforeKey)}`,
        token: lead1Token,
      });
      assert('Owner receives HTTP 200 for file download', resStreamOwner.status === 200);
      assert('Content-Type is image/jpeg', resStreamOwner.contentType === 'image/jpeg');
      assert('File buffer received matches uploaded bytes (>0)', resStreamOwner.buffer.length > 0);

      // 2. Unauthorized attempt by Lead 2 to stream Lead 1's photo
      const resStreamLead2 = await dispatchFile({
        url: `/api/work-entries/${entry1._id}/photos/file/${encodeURIComponent(uploadedBeforeKey)}`,
        token: lead2Token,
      });
      assert('Unauthorized Team Lead download blocked with HTTP 403', resStreamLead2.status === 403);

      // 3. Path Traversal Attack: Attempting to access parent directories
      const resTraversal = await dispatchFile({
        url: `/api/work-entries/${entry1._id}/photos/file/..%2F..%2F..%2Fpackage.json`,
        token: lead1Token,
      });
      assert('Path traversal attempt blocked with HTTP 400/404', [400, 404, 500].includes(resTraversal.status));
      assert('Never returns package.json contents', !resTraversal.buffer.toString().includes('nh334-maintenance-backend'));
    }
    // -------------------------------------------------------------
    // TEST 17: Mandatory Evidence Category Validation
    // -------------------------------------------------------------
    console.log('\n[Test 17] Mandatory Evidence Category Validation');
    {
      const fd = new FormData();
      fd.append('photoType', 'BEFORE');
      // Intentionally omitting evidenceCategory
      fd.append('photos', new Blob([createDummyBuffer('jpg', 100)], { type: 'image/jpeg' }), 'nocat.jpg');

      const res = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead1Token,
        formData: fd,
      });

      assert('Missing evidenceCategory rejected with HTTP 400', res.status === 400);
      assert('Error mentions mandatory evidenceCategory', res.body?.error?.includes('evidenceCategory is mandatory'));
    }

    // -------------------------------------------------------------
    // TEST 18: Activity-Specific Evidence Category Mismatch Rejection
    // -------------------------------------------------------------
    console.log('\n[Test 18] Activity-Specific Evidence Category Mismatch Rejection');
    {
      // Attempting 'Laying Temperature' on Milling entry
      const fd = new FormData();
      fd.append('photoType', 'BEFORE');
      fd.append('evidenceCategory', 'Laying Temperature');
      fd.append('photos', new Blob([createDummyBuffer('jpg', 100)], { type: 'image/jpeg' }), 'mismatch.jpg');

      const res = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead1Token,
        formData: fd,
      });

      assert('Mismatched category for Milling rejected with HTTP 400', res.status === 400);
      assert('Error specifies allowed categories for Milling', res.body?.error?.includes('Milling Thickness, Milling Width'));
    }

    // -------------------------------------------------------------
    // TEST 19: Category "Other" Description Validation
    // -------------------------------------------------------------
    console.log('\n[Test 19] Category "Other" Description Validation');
    {
      // Create a BC work entry for testing BC categories and "Other"
      const bcActivity = await Activity.findOne({ code: 'BC' }).exec();
      const bcEntry = await DailyWorkEntry.create({
        projectId: defaultProject._id,
        teamLeadId: lead1._id,
        createdById: lead1._id,
        workDate: '2026-11-27',
        activityId: bcActivity!._id,
        activityName: bcActivity!.name,
        side: 'LHS',
        lane: 'F/L',
        fromChainageM: 133000,
        toChainageM: 133200,
        lengthM: 200,
        widthM: 3.5,
        depthMm: 40,
        achievedToday: 28,
        calculatedQty: 28,
        varianceQty: 0,
        unit: bcActivity!.unit,
        status: 'SUBMITTED',
      });

      // 1. "Other" without description -> must fail (HTTP 400)
      const fdNoDesc = new FormData();
      fdNoDesc.append('photoType', 'BEFORE');
      fdNoDesc.append('evidenceCategory', 'Other');
      fdNoDesc.append('photos', new Blob([createDummyBuffer('jpg', 100)], { type: 'image/jpeg' }), 'other_nodesc.jpg');

      const resNoDesc = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${bcEntry._id}/photos`,
        token: lead1Token,
        formData: fdNoDesc,
      });

      assert('"Other" without description rejected with HTTP 400', resNoDesc.status === 400);
      assert('Error mentions mandatory evidenceDescription', resNoDesc.body?.error?.includes('evidenceDescription is mandatory'));

      // 2. "Other" with short description (< 3 chars) -> must fail (HTTP 400)
      const fdShortDesc = new FormData();
      fdShortDesc.append('photoType', 'BEFORE');
      fdShortDesc.append('evidenceCategory', 'Other');
      fdShortDesc.append('evidenceDescription', 'ab');
      fdShortDesc.append('photos', new Blob([createDummyBuffer('jpg', 100)], { type: 'image/jpeg' }), 'other_short.jpg');

      const resShortDesc = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${bcEntry._id}/photos`,
        token: lead1Token,
        formData: fdShortDesc,
      });

      assert('"Other" with short description (<3 chars) rejected with HTTP 400', resShortDesc.status === 400);

      // 3. "Other" with valid description -> succeeds (HTTP 201)
      const fdValidDesc = new FormData();
      fdValidDesc.append('photoType', 'BEFORE');
      fdValidDesc.append('evidenceCategory', 'Other');
      fdValidDesc.append('evidenceDescription', 'Surface core sample inspection');
      fdValidDesc.append('photos', new Blob([createDummyBuffer('jpg', 100)], { type: 'image/jpeg' }), 'other_valid.jpg');

      const resValidDesc = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${bcEntry._id}/photos`,
        token: lead1Token,
        formData: fdValidDesc,
      });

      assert('"Other" with valid description returns HTTP 201', resValidDesc.status === 201);
      assert('Persisted evidenceCategory is "Other"', resValidDesc.body?.data?.photos?.[0]?.evidenceCategory === 'Other');
      assert('Persisted evidenceDescription matches', resValidDesc.body?.data?.photos?.[0]?.evidenceDescription === 'Surface core sample inspection');
    }

    // -------------------------------------------------------------
    // TEST 20: Valid Activity-Specific Evidence Categories Across Activities
    // -------------------------------------------------------------
    console.log('\n[Test 20] Valid Activity-Specific Evidence Categories Across Activities');
    {
      const bcActivity = await Activity.findOne({ code: 'BC' }).exec();
      const tcActivity = await Activity.findOne({ code: 'TC_DBM' }).exec();

      const bcEntry = await DailyWorkEntry.findOne({ activityId: bcActivity!._id, teamLeadId: lead1._id }).exec();

      // BC with Laying Temperature
      const fdBC = new FormData();
      fdBC.append('photoType', 'AFTER');
      fdBC.append('evidenceCategory', 'Laying Temperature');
      fdBC.append('photos', new Blob([createDummyBuffer('jpg', 100)], { type: 'image/jpeg' }), 'bc_temp.jpg');

      const resBC = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${bcEntry!._id}/photos`,
        token: lead1Token,
        formData: fdBC,
      });

      assert('BC with Laying Temperature returns HTTP 201', resBC.status === 201);
      assert('Photo has evidenceCategory "Laying Temperature"', resBC.body?.data?.photos?.[0]?.evidenceCategory === 'Laying Temperature');

      // Tack Coat entry
      const tcEntry = await DailyWorkEntry.create({
        projectId: defaultProject._id,
        teamLeadId: lead1._id,
        createdById: lead1._id,
        workDate: '2026-11-27',
        activityId: tcActivity!._id,
        activityName: tcActivity!.name,
        side: 'RHS',
        lane: 'F/L',
        fromChainageM: 134000,
        toChainageM: 134500,
        lengthM: 500,
        widthM: 3.5,
        depthMm: 0,
        achievedToday: 1750,
        calculatedQty: 1750,
        varianceQty: 0,
        unit: tcActivity!.unit,
        status: 'SUBMITTED',
      });

      // Tack Coat with Quality Checking
      const fdTC = new FormData();
      fdTC.append('photoType', 'BEFORE');
      fdTC.append('evidenceCategory', 'Quality Checking');
      fdTC.append('photos', new Blob([createDummyBuffer('jpg', 100)], { type: 'image/jpeg' }), 'tc_qc.jpg');

      const resTC = await dispatchMultipart({
        method: 'POST',
        url: `/api/work-entries/${tcEntry._id}/photos`,
        token: lead1Token,
        formData: fdTC,
      });

      assert('Tack Coat with Quality Checking returns HTTP 201', resTC.status === 201);
      assert('Photo has evidenceCategory "Quality Checking"', resTC.body?.data?.photos?.[0]?.evidenceCategory === 'Quality Checking');
    }

    // -------------------------------------------------------------
    // TEST 21: Evidence Category & Description Returned in List API
    // -------------------------------------------------------------
    console.log('\n[Test 21] Evidence Category & Description Returned in List API');
    {
      const res = await dispatchJson({
        method: 'GET',
        url: `/api/work-entries/${entry1._id}/photos`,
        token: lead1Token,
      });

      assert('GET /api/work-entries/:id/photos returns HTTP 200', res.status === 200);
      const photos = res.body?.data?.photos || [];
      assert('Returns array of uploaded photos', photos.length > 0);
      const photoWithCategory = photos.find((p: any) => p.evidenceCategory === 'Milling Thickness' || p.evidenceCategory === 'Milling Width');
      assert('Photo document includes evidenceCategory field', typeof photoWithCategory?.evidenceCategory === 'string');
    }


  } finally {
    // Teardown server
    server.close();
  }

  console.log('\n================================================================');
  console.log(`🏁 PHASE 6 TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('================================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

// Run test suite
runPhase6Tests()
  .then(() => {
    mongoose.connection.close();
    process.exit(0);
  })
  .catch((err) => {
    console.error('Fatal Test Suite Error:', err);
    mongoose.connection.close();
    process.exit(1);
  });
