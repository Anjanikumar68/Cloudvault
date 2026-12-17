import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { authConfig, validateAuthConfig } from '../src/config/auth.js';
import { connectDB } from '../src/config/db.js';
import { authenticate, authorizeRoles } from '../src/middleware/auth.middleware.js';
import User from '../src/models/User.model.js';

const TEST_RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const PRIMARY_EMAIL = `auth-test-primary-${TEST_RUN_ID}@cloudvault.test`;
const INACTIVE_EMAIL = `auth-test-inactive-${TEST_RUN_ID}@cloudvault.test`;
const TEST_PASSWORD = 'StrongPassword123!';

let server;
let baseUrl;
let activeCookie = '';

function extractCookieValue(setCookieHeaders, cookieName) {
  for (const header of setCookieHeaders) {
    if (header.startsWith(`${cookieName}=`)) {
      return header.split(';')[0];
    }
  }
  return '';
}

function findSetCookieHeader(setCookieHeaders, cookieName) {
  return setCookieHeaders.find((header) => header.startsWith(`${cookieName}=`)) || '';
}

describe('CloudVault Authentication API', () => {
  before(async () => {
    validateAuthConfig();
    await connectDB();

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address();
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await User.deleteMany({
      email: { $regex: `^auth-test-.*-${TEST_RUN_ID}@cloudvault\\.test$` },
    });
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  it('1. Registers a new user, sets HttpOnly cookie, normalizes email, and prevents role escalation', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: '  Test User  ',
        email: `  ${PRIMARY_EMAIL.toUpperCase()}  `,
        password: TEST_PASSWORD,
        role: 'admin',
      }),
    });

    const body = await res.json();
    const setCookies = res.headers.getSetCookie();
    const tokenCookieHeader = findSetCookieHeader(setCookies, authConfig.cookieName);

    assert.equal(res.status, 201);
    assert.equal(body.success, true);
    assert.equal(body.data.user.name, 'Test User');
    assert.equal(body.data.user.email, PRIMARY_EMAIL);
    assert.equal(body.data.user.role, 'user');
    assert.equal('password' in body.data.user, false);
    assert.equal('token' in body.data, false);
    assert.equal(JSON.stringify(body).includes('eyJ'), false);

    assert.ok(tokenCookieHeader.includes('HttpOnly'));
    assert.ok(tokenCookieHeader.includes('Path=/'));
    assert.ok(tokenCookieHeader.includes('SameSite=Lax'));

    activeCookie = extractCookieValue(setCookies, authConfig.cookieName);
    assert.ok(activeCookie.startsWith(`${authConfig.cookieName}=`));
  });

  it('2. Rejects duplicate email registration with 409', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Duplicate User',
        email: PRIMARY_EMAIL,
        password: TEST_PASSWORD,
      }),
    });

    const body = await res.json();
    assert.equal(res.status, 409);
    assert.equal(body.success, false);
  });

  it('3. Rejects invalid email format with 400', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad Email User',
        email: 'not-an-email',
        password: TEST_PASSWORD,
      }),
    });

    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.success, false);
  });

  it('4. Rejects weak password shorter than 8 characters with 400', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Weak Pass User',
        email: `auth-test-weak-${TEST_RUN_ID}@cloudvault.test`,
        password: 'short',
      }),
    });

    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.success, false);
  });

  it('5. Logs in successfully with valid credentials and issues HttpOnly cookie without leaking password or JWT in body', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: PRIMARY_EMAIL,
        password: TEST_PASSWORD,
      }),
    });

    const body = await res.json();
    const setCookies = res.headers.getSetCookie();
    const tokenCookieHeader = findSetCookieHeader(setCookies, authConfig.cookieName);

    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.user.email, PRIMARY_EMAIL);
    assert.equal('password' in body.data.user, false);
    assert.equal('token' in body.data, false);
    assert.equal(JSON.stringify(body).includes('eyJ'), false);
    assert.ok(tokenCookieHeader.includes('HttpOnly'));

    activeCookie = extractCookieValue(setCookies, authConfig.cookieName);
  });

  it('6. Rejects incorrect password with generic 401 message', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: PRIMARY_EMAIL,
        password: 'WrongPassword999!',
      }),
    });

    const body = await res.json();
    assert.equal(res.status, 401);
    assert.equal(body.success, false);
    assert.equal(body.message, 'Invalid email or password.');
  });

  it('7. Rejects missing credentials with 400', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: '',
        password: '',
      }),
    });

    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.success, false);
  });

  it('8. Returns authenticated user from GET /api/auth/me with valid cookie', async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'GET',
      headers: { Cookie: activeCookie },
    });

    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.user.email, PRIMARY_EMAIL);
    assert.equal('password' in body.data.user, false);
  });

  it('9. Rejects GET /api/auth/me without cookie with 401', async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'GET',
    });

    const body = await res.json();
    assert.equal(res.status, 401);
    assert.equal(body.success, false);
  });

  it('10. Restores session cleanly across repeated /api/auth/me requests (simulated refresh)', async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'GET',
      headers: { Cookie: activeCookie },
    });

    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.data.user.email, PRIMARY_EMAIL);
  });

  it('11. Logs out and clears the authentication cookie, blocking subsequent protected access', async () => {
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: activeCookie },
    });

    const logoutBody = await logoutRes.json();
    const setCookies = logoutRes.headers.getSetCookie();
    const clearedHeader = findSetCookieHeader(setCookies, authConfig.cookieName);
    const clearedCookie = extractCookieValue(setCookies, authConfig.cookieName);

    assert.equal(logoutRes.status, 200);
    assert.equal(logoutBody.success, true);
    assert.ok(clearedHeader.includes('HttpOnly'));
    assert.ok(clearedHeader.includes('Path=/'));
    assert.ok(clearedHeader.includes('SameSite=Lax'));
    assert.equal(clearedCookie, `${authConfig.cookieName}=`);

    const afterLogoutRes = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'GET',
      headers: { Cookie: clearedCookie },
    });
    assert.equal(afterLogoutRes.status, 401);
  });

  it('12. Rejects inactive user login and enforces role authorization middleware', async () => {
    await User.create({
      name: 'Inactive User',
      email: INACTIVE_EMAIL,
      password: TEST_PASSWORD,
      isActive: false,
    });

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: INACTIVE_EMAIL,
        password: TEST_PASSWORD,
      }),
    });

    const loginBody = await loginRes.json();
    assert.equal(loginRes.status, 403);
    assert.equal(loginBody.success, false);

    // Verify authorizeRoles middleware rejects non-admin req.user
    const roleApp = express();
    roleApp.use((req, _res, next) => {
      req.user = { id: '123', role: 'user' };
      next();
    });
    roleApp.get('/admin-only', authorizeRoles('admin'), (_req, res) => {
      res.json({ ok: true });
    });
    roleApp.use((err, _req, res, _next) => {
      res.status(err.statusCode || 500).json({ success: false, message: err.message });
    });

    const roleServer = await new Promise((resolve) => {
      const s = roleApp.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const roleUrl = `http://127.0.0.1:${roleServer.address().port}/admin-only`;
      const roleRes = await fetch(roleUrl);
      assert.equal(roleRes.status, 403);
    } finally {
      await new Promise((resolve) => roleServer.close(resolve));
    }

    // Verify authenticate is exported as a function
    assert.equal(typeof authenticate, 'function');
  });

  it('13. Enforces auth rate limiting after repeated requests to /api/auth/login', async () => {
    let rateLimitedResponse = null;

    for (let i = 0; i < 20; i += 1) {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: PRIMARY_EMAIL,
          password: 'WrongPassword999!',
        }),
      });

      if (res.status === 429) {
        rateLimitedResponse = { status: res.status, body: await res.json() };
        break;
      }
    }

    assert.ok(rateLimitedResponse, 'Expected auth rate limiter to return HTTP 429');
    assert.equal(rateLimitedResponse.status, 429);
    assert.equal(rateLimitedResponse.body.success, false);
  });
});
