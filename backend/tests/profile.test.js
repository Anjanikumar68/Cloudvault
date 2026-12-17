import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { authConfig, validateAuthConfig } from '../src/config/auth.js';
import env from '../src/config/env.js';
import User from '../src/models/User.model.js';

const TEST_RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const USER_EMAIL = `profile-test-${TEST_RUN_ID}@cloudvault.test`;
const INITIAL_PASSWORD = 'InitialPassword123!';
const NEW_PASSWORD = 'UpdatedPassword456!';

let server;
let baseUrl;
let userId = '';
let userCookie = '';

function extractCookie(setCookieHeaders) {
  for (const header of setCookieHeaders) {
    if (header.startsWith(`${authConfig.cookieName}=`)) {
      return header.split(';')[0];
    }
  }
  return '';
}

describe('CloudVault Profile & Password Management APIs', () => {
  before(async () => {
    validateAuthConfig();
    if (!env.mongodbUri) {
      throw new Error('MONGODB_URI is required to run integration tests.');
    }

    await mongoose.connect(env.mongodbUri, { dbName: 'cloudvault_test' });
    await User.syncIndexes();

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Original Name',
        email: USER_EMAIL,
        password: INITIAL_PASSWORD,
      }),
    });
    const regBody = await regRes.json();
    assert.equal(regRes.status, 201);
    userId = regBody.data.user.id;
    userCookie = extractCookie(regRes.headers.getSetCookie());
  });

  after(async () => {
    if (userId) {
      await User.deleteOne({ _id: userId });
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  it('1. Rejects unauthenticated profile and password updates with 401', async () => {
    const [profileRes, passwordRes] = await Promise.all([
      fetch(`${baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Hacker' }),
      }),
      fetch(`${baseUrl}/api/auth/password`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: INITIAL_PASSWORD,
          newPassword: NEW_PASSWORD,
        }),
      }),
    ]);

    assert.equal(profileRes.status, 401);
    assert.equal(passwordRes.status, 401);
  });

  it('2. Updates user name, trims whitespace, ignores email/role tampering, and persists in MongoDB', async () => {
    const res = await fetch(`${baseUrl}/api/auth/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userCookie,
      },
      body: JSON.stringify({
        name: '  Updated Name  ',
        email: 'tampered@evil.com',
        role: 'admin',
      }),
    });

    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.user.name, 'Updated Name');
    assert.equal(body.data.user.email, USER_EMAIL);
    assert.equal(body.data.user.role, 'user');
    assert.equal('password' in body.data.user, false);

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: userCookie },
    });
    const meBody = await meRes.json();
    assert.equal(meRes.status, 200);
    assert.equal(meBody.data.user.name, 'Updated Name');
  });

  it('3. Rejects invalid profile names with 400', async () => {
    const [shortRes, nonStringRes] = await Promise.all([
      fetch(`${baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: userCookie },
        body: JSON.stringify({ name: 'A' }),
      }),
      fetch(`${baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: userCookie },
        body: JSON.stringify({ name: { $ne: '' } }),
      }),
    ]);

    assert.equal(shortRes.status, 400);
    assert.equal(nonStringRes.status, 400);
  });

  it('4. Rejects incorrect current password, weak new password, and identical new password', async () => {
    const [wrongCurrRes, weakNewRes, samePassRes, mismatchRes] = await Promise.all([
      fetch(`${baseUrl}/api/auth/password`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: userCookie },
        body: JSON.stringify({
          currentPassword: 'WrongPassword999!',
          newPassword: NEW_PASSWORD,
        }),
      }),
      fetch(`${baseUrl}/api/auth/password`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: userCookie },
        body: JSON.stringify({
          currentPassword: INITIAL_PASSWORD,
          newPassword: 'short',
        }),
      }),
      fetch(`${baseUrl}/api/auth/password`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: userCookie },
        body: JSON.stringify({
          currentPassword: INITIAL_PASSWORD,
          newPassword: INITIAL_PASSWORD,
        }),
      }),
      fetch(`${baseUrl}/api/auth/password`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: userCookie },
        body: JSON.stringify({
          currentPassword: INITIAL_PASSWORD,
          newPassword: NEW_PASSWORD,
          confirmPassword: 'DifferentPassword789!',
        }),
      }),
    ]);

    assert.equal(wrongCurrRes.status, 401);
    assert.equal(weakNewRes.status, 400);
    assert.equal(samePassRes.status, 400);
    assert.equal(mismatchRes.status, 400);
  });

  it('5. Changes password securely, invalidates old password login, and allows login with new password', async () => {
    const changeRes = await fetch(`${baseUrl}/api/auth/password`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: userCookie },
      body: JSON.stringify({
        currentPassword: INITIAL_PASSWORD,
        newPassword: NEW_PASSWORD,
        confirmPassword: NEW_PASSWORD,
      }),
    });

    const changeBody = await changeRes.json();
    assert.equal(changeRes.status, 200);
    assert.equal(changeBody.success, true);
    assert.equal('password' in changeBody.data.user, false);
    assert.equal(JSON.stringify(changeBody).includes('eyJ'), false);

    // Old password must fail
    const oldLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: USER_EMAIL,
        password: INITIAL_PASSWORD,
      }),
    });
    assert.equal(oldLoginRes.status, 401);

    // New password must succeed
    const newLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: USER_EMAIL,
        password: NEW_PASSWORD,
      }),
    });
    assert.equal(newLoginRes.status, 200);
  });
});
