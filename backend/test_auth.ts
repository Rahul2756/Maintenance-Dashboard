import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AuthService } from './src/services/auth.service';
import { validateLoginInput } from './src/validators/auth.validator';
import { authorizeRoles, requireAdmin, requireTeamLeadOrAdmin } from './src/middleware/role.middleware';
import { authenticateJwt } from './src/middleware/auth.middleware';
import { User, IUser } from './src/models/User';
import { config, validateJwtSecret } from './src/config/env';
import { AuthController } from './src/controllers/auth.controller';

// ==========================================
// MOCK DATABASE & FIXTURES FOR ISOLATED TESTING
// (Clearly distinguished: Runs in-memory without live MongoDB Atlas connection)
// ==========================================

const MOCK_ADMIN_PASSWORD = 'AdminSecurePassword@2026';
const MOCK_LEAD_PASSWORD = 'LeadSecurePassword@2026';

let mockAdminHash: string;
let mockLeadHash: string;

interface MockUserStore {
  _id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  role: 'admin' | 'team_lead';
  status: 'active' | 'inactive';
  lastLoginAt: Date | null;
  save: () => Promise<void>;
}

const mockUsers: Record<string, MockUserStore> = {};

function setupMockDatabase() {
  mockAdminHash = bcrypt.hashSync(MOCK_ADMIN_PASSWORD, 10);
  mockLeadHash = bcrypt.hashSync(MOCK_LEAD_PASSWORD, 10);

  mockUsers['admin@nh334.in'] = {
    _id: '6735e100a1b2c3d4e5f60000',
    fullName: 'Executive Admin',
    email: 'admin@nh334.in',
    passwordHash: mockAdminHash,
    role: 'admin',
    status: 'active',
    lastLoginAt: null,
    save: async function () {
      this.lastLoginAt = new Date();
    },
  };

  mockUsers['suresh.lead@nh334.in'] = {
    _id: '6735e100a1b2c3d4e5f60001',
    fullName: 'Suresh Sharma',
    email: 'suresh.lead@nh334.in',
    passwordHash: mockLeadHash,
    role: 'team_lead',
    status: 'active',
    lastLoginAt: null,
    save: async function () {
      this.lastLoginAt = new Date();
    },
  };

  mockUsers['inactive.lead@nh334.in'] = {
    _id: '6735e100a1b2c3d4e5f60002',
    fullName: 'Inactive Lead',
    email: 'inactive.lead@nh334.in',
    passwordHash: mockLeadHash,
    role: 'team_lead',
    status: 'inactive', // Inactive user
    lastLoginAt: null,
    save: async function () {},
  };

  // Mock User.findOne to intercept queries without live MongoDB
  User.findOne = (query: any) => {
    return {
      exec: async () => {
        const email = String(query.email || '').toLowerCase();
        return (mockUsers[email] as any) || null;
      },
    } as any;
  };

  // Mock User.findById to intercept queries without live MongoDB
  User.findById = (id: any) => {
    return {
      select: () => ({
        exec: async () => {
          const idStr = String(id);
          const found = Object.values(mockUsers).find(u => u._id === idStr);
          if (!found) return null;
          return {
            _id: { toString: () => found._id },
            fullName: found.fullName,
            email: found.email,
            role: found.role,
            status: found.status,
          } as any;
        },
      }),
    } as any;
  };
}

// Simple test assertions helper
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

async function runPhase4Tests() {
  console.log('================================================================');
  console.log('🧪 NH-334 DASHBOARD PHASE 4: AUTHENTICATION & MIDDLEWARE TESTS');
  console.log('   (Using in-memory mocked MongoDB store for offline verification)');
  console.log('================================================================\n');

  setupMockDatabase();

  // Helper to test HTTP API responses via AuthController.login
  async function testLoginApi(email: string, password: string): Promise<{ statusCode: number; body: any }> {
    let statusCode = 200;
    let body: any = null;
    const req: any = { body: { email, password } };
    const res: any = {
      status: (code: number) => {
        statusCode = code;
        return { json: (data: any) => { body = data; } };
      },
      json: (data: any) => { body = data; },
    };
    await AuthController.login(req, res);
    return { statusCode, body };
  }

  // -------------------------------------------------------------
  // Test 1: Login with valid credentials (Admin & Team Lead)
  // -------------------------------------------------------------
  console.log('[Test 1] Login with valid credentials (Active Admin & Team Lead)');
  try {
    const adminLogin = await AuthService.authenticateUser('admin@nh334.in', MOCK_ADMIN_PASSWORD);
    assert('Admin login succeeds with valid token returned', typeof adminLogin.token === 'string' && adminLogin.token.length > 20);
    assert('Admin user role is "admin"', adminLogin.user.role === 'admin');
    assert('Admin passwordHash is NOT returned in response', (adminLogin.user as any).passwordHash === undefined);

    const adminApi = await testLoginApi('admin@nh334.in', MOCK_ADMIN_PASSWORD);
    assert('Admin login API returns HTTP 200', adminApi.statusCode === 200);
    assert('Admin login API returns token and user role', adminApi.body?.data?.user?.role === 'admin');

    const leadLogin = await AuthService.authenticateUser('suresh.lead@nh334.in', MOCK_LEAD_PASSWORD);
    assert('Team Lead login succeeds with valid token returned', typeof leadLogin.token === 'string');
    assert('Team Lead role is "team_lead"', leadLogin.user.role === 'team_lead');
    assert('Team Lead passwordHash is NOT returned in response', (leadLogin.user as any).passwordHash === undefined);

    const leadApi = await testLoginApi('suresh.lead@nh334.in', MOCK_LEAD_PASSWORD);
    assert('Team Lead login API returns HTTP 200', leadApi.statusCode === 200);
    assert('Team Lead login API returns token and user role', leadApi.body?.data?.user?.role === 'team_lead');
  } catch (err: any) {
    assert('Login with valid credentials failed unexpectedly', false, err.message);
  }

  // -------------------------------------------------------------
  // Test 2: Login with incorrect password
  // -------------------------------------------------------------
  console.log('\n[Test 2] Login with incorrect password');
  try {
    await AuthService.authenticateUser('admin@nh334.in', 'WrongPassword123!');
    assert('Login should have failed on incorrect password', false);
  } catch (err: any) {
    assert('Fails with generic anti-enumeration message', err.message === 'Invalid email or password.');
  }

  const wrongPwdApi = await testLoginApi('admin@nh334.in', 'WrongPassword123!');
  assert('Incorrect password returns HTTP 401', wrongPwdApi.statusCode === 401);
  assert('Incorrect password returns generic error body', wrongPwdApi.body?.error === 'Invalid email or password.');

  // -------------------------------------------------------------
  // Test 3: Login with unknown email
  // -------------------------------------------------------------
  console.log('\n[Test 3] Login with unknown email');
  try {
    await AuthService.authenticateUser('nonexistent.user@nh334.in', 'AnyPassword123');
    assert('Login should have failed for unknown email', false);
  } catch (err: any) {
    assert('Fails with identical generic error message (anti-enumeration)', err.message === 'Invalid email or password.');
  }

  const unknownEmailApi = await testLoginApi('nonexistent.user@nh334.in', 'AnyPassword123');
  assert('Unknown email returns HTTP 401', unknownEmailApi.statusCode === 401);
  assert('Unknown email error matches incorrect password error exactly', unknownEmailApi.body?.error === wrongPwdApi.body?.error);

  // -------------------------------------------------------------
  // Test 4: Inactive account tests (Anti-enumeration verification)
  // -------------------------------------------------------------
  console.log('\n[Test 4] Inactive account enumeration protection');

  // Case 4a: Inactive account with INCORRECT password -> MUST return generic HTTP 401
  const inactiveWrongPwdApi = await testLoginApi('inactive.lead@nh334.in', 'WrongPassword123!');
  assert('Inactive account with incorrect password returns HTTP 401 (No enumeration)', inactiveWrongPwdApi.statusCode === 401);
  assert('Inactive account with incorrect password returns generic error', inactiveWrongPwdApi.body?.error === 'Invalid email or password.');

  // Case 4b: Inactive account with CORRECT password -> Returns HTTP 403
  try {
    await AuthService.authenticateUser('inactive.lead@nh334.in', MOCK_LEAD_PASSWORD);
    assert('Login should have failed for inactive account with valid password', false);
  } catch (err: any) {
    assert('Fails with explicit inactive account message on valid credentials', err.message === 'Account is inactive. Please contact your system administrator.');
  }

  const inactiveCorrectPwdApi = await testLoginApi('inactive.lead@nh334.in', MOCK_LEAD_PASSWORD);
  assert('Inactive account with correct password returns HTTP 403', inactiveCorrectPwdApi.statusCode === 403);
  assert('Inactive account with correct password returns inactive notification', inactiveCorrectPwdApi.body?.error.includes('inactive'));

  // -------------------------------------------------------------
  // Test 5: Access /api/auth/me with a valid token
  // -------------------------------------------------------------
  console.log('\n[Test 5] Access /api/auth/me with a valid token');
  const validToken = AuthService.generateToken({
    userId: '6735e100a1b2c3d4e5f60000',
    email: 'admin@nh334.in',
    role: 'admin',
  });

  const reqValid: any = {
    headers: { authorization: `Bearer ${validToken}` },
  };
  const resValid: any = {
    status: (code: number) => ({ json: (data: any) => { resValid.statusCode = code; resValid.body = data; } }),
  };
  let nextCalled = false;
  await authenticateJwt(reqValid, resValid, () => { nextCalled = true; });

  assert('authenticateJwt calls next() on valid token', nextCalled === true);
  assert('req.user is populated with user profile', reqValid.user?.email === 'admin@nh334.in');
  assert('req.user does NOT contain passwordHash', (reqValid.user as any)?.passwordHash === undefined);

  // -------------------------------------------------------------
  // Test 6: Access /api/auth/me without a token
  // -------------------------------------------------------------
  console.log('\n[Test 6] Access /api/auth/me without a token');
  const reqNoToken: any = { headers: {} };
  let statusCodeNoToken = 0;
  let bodyNoToken: any = null;
  const resNoToken: any = {
    status: (code: number) => {
      statusCodeNoToken = code;
      return { json: (data: any) => { bodyNoToken = data; } };
    },
  };
  await authenticateJwt(reqNoToken, resNoToken, () => {});
  assert('Returns HTTP 401 when Authorization header is missing', statusCodeNoToken === 401);
  assert('Error message specifies missing Bearer token', bodyNoToken?.error.includes('Missing or malformed'));

  // -------------------------------------------------------------
  // Test 7: Access /api/auth/me with an invalid or expired token
  // -------------------------------------------------------------
  console.log('\n[Test 7] Access /api/auth/me with an invalid or expired token');
  const reqInvalidToken: any = {
    headers: { authorization: 'Bearer completely_invalid_jwt_signature' },
  };
  let statusCodeInvalid = 0;
  const resInvalid: any = {
    status: (code: number) => {
      statusCodeInvalid = code;
      return { json: (data: any) => {} };
    },
  };
  await authenticateJwt(reqInvalidToken, resInvalid, () => {});
  assert('Returns HTTP 401 for corrupted token signature', statusCodeInvalid === 401);

  // Expired token simulation
  const expiredToken = jwt.sign(
    { userId: '6735e100a1b2c3d4e5f60000', email: 'admin@nh334.in', role: 'admin' },
    config.jwtSecret,
    { expiresIn: '-1s' }
  );
  const reqExpired: any = {
    headers: { authorization: `Bearer ${expiredToken}` },
  };
  let bodyExpired: any = null;
  const resExpired: any = {
    status: (code: number) => ({ json: (data: any) => { bodyExpired = data; } }),
  };
  await authenticateJwt(reqExpired, resExpired, () => {});
  assert('Returns expired session message for expired token', bodyExpired?.error.includes('expired'));

  // -------------------------------------------------------------
  // Test 8: Admin-only authorization (requireAdmin)
  // -------------------------------------------------------------
  console.log('\n[Test 8] Admin-only authorization guard');
  const adminGuard = requireAdmin;

  // Admin attempt:
  const adminReq: any = { user: { role: 'admin', email: 'admin@nh334.in' } };
  let adminNextCalled = false;
  adminGuard(adminReq, {} as any, () => { adminNextCalled = true; });
  assert('Admin successfully passes requireAdmin guard', adminNextCalled === true);

  // Team Lead attempt on Admin-only route:
  const leadReq: any = { user: { role: 'team_lead', email: 'suresh.lead@nh334.in' } };
  let leadForbiddenStatus = 0;
  let leadForbiddenBody: any = null;
  const leadRes: any = {
    status: (code: number) => {
      leadForbiddenStatus = code;
      return { json: (data: any) => { leadForbiddenBody = data; } };
    },
  };
  let leadNextCalled = false;
  adminGuard(leadReq, leadRes, () => { leadNextCalled = true; });
  assert('Team Lead is BLOCKED from Admin-only route', leadNextCalled === false);
  assert('Returns HTTP 403 Forbidden', leadForbiddenStatus === 403);
  assert('Error message explicitly identifies insufficient permissions', leadForbiddenBody?.error.includes('Forbidden'));

  // -------------------------------------------------------------
  // Test 9: Team Lead authorization (requireTeamLeadOrAdmin)
  // -------------------------------------------------------------
  console.log('\n[Test 9] Team Lead & Admin dual-access route guard');
  const dualGuard = requireTeamLeadOrAdmin;

  let dualLeadPassed = false;
  dualGuard({ user: { role: 'team_lead' } } as any, {} as any, () => { dualLeadPassed = true; });
  assert('Team Lead passes dual access route', dualLeadPassed === true);

  let dualAdminPassed = false;
  dualGuard({ user: { role: 'admin' } } as any, {} as any, () => { dualAdminPassed = true; });
  assert('Admin also passes dual access route', dualAdminPassed === true);

  // -------------------------------------------------------------
  // Test 10: Confirm passwordHash is never returned or leaked
  // -------------------------------------------------------------
  console.log('\n[Test 10] Confirm passwordHash is never leaked');
  const loginResponse = await AuthService.authenticateUser('admin@nh334.in', MOCK_ADMIN_PASSWORD);
  const responseKeys = Object.keys(loginResponse.user);
  assert('User profile keys contain only safe fields', !responseKeys.includes('passwordHash'));
  assert('passwordHash is completely absent from response JSON', JSON.stringify(loginResponse).includes('passwordHash') === false);

  // -------------------------------------------------------------
  // Test 11: Production JWT Secret Validation (Fix 2)
  // -------------------------------------------------------------
  console.log('\n[Test 11] Production JWT Secret Validation');

  // 11a: Missing JWT_SECRET in production causes configuration failure
  let missingSecretFailed = false;
  try {
    validateJwtSecret(undefined, 'production');
  } catch (err: any) {
    missingSecretFailed = true;
    assert('Missing JWT_SECRET in production throws fatal error', err.message.includes('mandatory in production mode'));
  }
  assert('Missing JWT_SECRET is strictly rejected in production', missingSecretFailed);

  // 11b: Empty JWT_SECRET in production causes configuration failure
  let emptySecretFailed = false;
  try {
    validateJwtSecret('   ', 'production');
  } catch (err: any) {
    emptySecretFailed = true;
    assert('Empty JWT_SECRET in production throws fatal error', err.message.includes('mandatory in production mode'));
  }
  assert('Empty JWT_SECRET is strictly rejected in production', emptySecretFailed);

  // 11c: Short JWT_SECRET (< 32 chars) in production is rejected
  let shortSecretFailed = false;
  try {
    validateJwtSecret('too_short_secret_key_1234', 'production');
  } catch (err: any) {
    shortSecretFailed = true;
    assert('Short JWT_SECRET in production throws length error', err.message.includes('too short for production'));
  }
  assert('Short JWT_SECRET (< 32 chars) is strictly rejected in production', shortSecretFailed);

  // 11d: Placeholder/development JWT_SECRET in production is rejected
  let placeholderDevFailed = false;
  try {
    validateJwtSecret('dev_secret_key_nh334_jwt_token_must_be_configured_in_env', 'production');
  } catch (err: any) {
    placeholderDevFailed = true;
    assert('Placeholder dev secret in production throws placeholder error', err.message.includes('insecure development or placeholder secret'));
  }
  assert('Known development secret is rejected in production', placeholderDevFailed);

  let placeholderExampleFailed = false;
  try {
    validateJwtSecret('your_jwt_secret_key_min_32_characters_long_random_string', 'production');
  } catch (err: any) {
    placeholderExampleFailed = true;
    assert('Example placeholder secret in production throws placeholder error', err.message.includes('insecure development or placeholder secret'));
  }
  assert('Example placeholder secret is rejected in production', placeholderExampleFailed);

  // 11e: Valid strong JWT_SECRET in production is accepted
  const validProductionSecret = 'nh334_high_entropy_prod_secret_key_2026_super_secure_crypto_hash';
  let productionSecretAccepted = false;
  try {
    const validated = validateJwtSecret(validProductionSecret, 'production');
    productionSecretAccepted = validated === validProductionSecret;
  } catch (err: any) {
    productionSecretAccepted = false;
  }
  assert('Valid strong JWT_SECRET (>= 32 chars) in production is accepted', productionSecretAccepted);

  // 11f: Local development configuration still works (fallback allowed)
  let devFallbackAccepted = false;
  try {
    const devValidated = validateJwtSecret(undefined, 'development');
    devFallbackAccepted = typeof devValidated === 'string' && devValidated.length > 0;
  } catch (err: any) {
    devFallbackAccepted = false;
  }
  assert('Local development configuration still works with default fallback', devFallbackAccepted);

  // -------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------
  console.log('\n================================================================');
  console.log(`🏁 TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('================================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runPhase4Tests().catch(err => {
  console.error('[FATAL TEST ERROR]', err);
  process.exit(1);
});
