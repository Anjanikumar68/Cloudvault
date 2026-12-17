import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { authConfig, validateAuthConfig } from '../src/config/auth.js';
import env from '../src/config/env.js';
import File from '../src/models/File.model.js';
import Share from '../src/models/Share.model.js';
import User from '../src/models/User.model.js';
import { getStorageProvider } from '../src/services/storage/index.js';
import { hashShareToken } from '../src/utils/shareToken.js';

const TEST_RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const OWNER_EMAIL = `share-owner-${TEST_RUN_ID}@cloudvault.test`;
const RECIPIENT_EMAIL = `share-recipient-${TEST_RUN_ID}@cloudvault.test`;
const OUTSIDER_EMAIL = `share-outsider-${TEST_RUN_ID}@cloudvault.test`;
const TEST_PASSWORD = 'StrongPassword123!';

const storageProvider = getStorageProvider();

let server;
let baseUrl;
let ownerCookie = '';
let recipientCookie = '';
let outsiderCookie = '';
let ownerId = '';
let recipientId = '';
let outsiderId = '';

const createdStorageKeys = new Set();

function extractCookie(setCookieHeaders, name = authConfig.cookieName) {
  for (const header of setCookieHeaders) {
    if (header.startsWith(`${name}=`)) {
      return header.split(';')[0];
    }
  }
  return '';
}

async function registerUser(name, email) {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password: TEST_PASSWORD }),
  });
  const body = await res.json();
  assert.equal(res.status, 201);
  return {
    userId: body.data.user.id,
    cookie: extractCookie(res.headers.getSetCookie()),
  };
}

async function uploadFile(cookie, name, content, mimeType) {
  const form = new FormData();
  form.append('files', new globalThis.File([content], name, { type: mimeType }));

  const res = await fetch(`${baseUrl}/api/files/upload`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: form,
  });
  const body = await res.json();
  assert.equal(res.status, 201);

  const dbDoc = await File.findById(body.data.file.id).select('+storageKey').lean();
  if (dbDoc?.storageKey) createdStorageKeys.add(dbDoc.storageKey);

  return body.data.file;
}

describe('CloudVault File Sharing & Permissions APIs', () => {
  let sharedPdf;
  let deletedFile;

  before(async () => {
    validateAuthConfig();
    if (!env.mongodbUri) {
      throw new Error('MONGODB_URI is required to run integration tests.');
    }

    await mongoose.connect(env.mongodbUri, { dbName: 'cloudvault_test' });
    await Promise.all([File.syncIndexes(), Share.syncIndexes()]);

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });

    const owner = await registerUser('Share Owner', OWNER_EMAIL);
    const recipient = await registerUser('Share Recipient', RECIPIENT_EMAIL);
    const outsider = await registerUser('Share Outsider', OUTSIDER_EMAIL);

    ownerId = owner.userId;
    ownerCookie = owner.cookie;
    recipientId = recipient.userId;
    recipientCookie = recipient.cookie;
    outsiderId = outsider.userId;
    outsiderCookie = outsider.cookie;

    sharedPdf = await uploadFile(
      ownerCookie,
      'architecture-spec.pdf',
      '%PDF-1.4 sharing spec',
      'application/pdf'
    );
    deletedFile = await uploadFile(
      ownerCookie,
      'trashed-doc.txt',
      'deleted text',
      'text/plain'
    );

    const delRes = await fetch(`${baseUrl}/api/files/${deletedFile.id}`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(delRes.status, 200);
  });

  after(async () => {
    const remainingFiles = await File.find({
      ownerId: { $in: [ownerId, recipientId, outsiderId] },
    })
      .select('+storageKey')
      .lean();
    for (const file of remainingFiles) {
      if (file.storageKey) createdStorageKeys.add(file.storageKey);
    }

    await Promise.allSettled(
      Array.from(createdStorageKeys).map((key) => storageProvider.deleteFile(key))
    );

    await Promise.all([
      Share.deleteMany({ ownerId: { $in: [ownerId, recipientId, outsiderId] } }),
      File.deleteMany({ ownerId: { $in: [ownerId, recipientId, outsiderId] } }),
      User.deleteMany({ _id: { $in: [ownerId, recipientId, outsiderId] } }),
    ]);

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  let userShareId = '';

  it('1, 3, 4, 24. Rejects unauthenticated sharing, unknown recipient, self-sharing, and sharing deleted files', async () => {
    const [unauthRes, unknownRes, selfRes, deletedRes] = await Promise.all([
      fetch(`${baseUrl}/api/shares`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileId: sharedPdf.id, email: RECIPIENT_EMAIL, permission: 'viewer' }),
      }),
      fetch(`${baseUrl}/api/shares`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({
          fileId: sharedPdf.id,
          email: `nobody-${TEST_RUN_ID}@cloudvault.test`,
          permission: 'viewer',
        }),
      }),
      fetch(`${baseUrl}/api/shares`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({ fileId: sharedPdf.id, email: OWNER_EMAIL, permission: 'viewer' }),
      }),
      fetch(`${baseUrl}/api/shares`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({
          fileId: deletedFile.id,
          email: RECIPIENT_EMAIL,
          permission: 'viewer',
        }),
      }),
    ]);

    assert.equal(unauthRes.status, 401);
    assert.equal(unknownRes.status, 404);
    assert.equal(selfRes.status, 400);
    assert.equal(deletedRes.status, 404);
  });

  it('2, 5, 13. Shares file with registered user, prevents duplicates, and blocks unshared cross-user access', async () => {
    // 13. Outsider without share cannot access file
    const outsiderRes = await fetch(`${baseUrl}/api/files/${sharedPdf.id}`, {
      headers: { Cookie: outsiderCookie },
    });
    assert.equal(outsiderRes.status, 404);

    // 2. Owner shares with recipient as viewer
    const shareRes = await fetch(`${baseUrl}/api/shares`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({
        fileId: sharedPdf.id,
        email: RECIPIENT_EMAIL,
        permission: 'viewer',
      }),
    });
    const shareBody = await shareRes.json();
    assert.equal(shareRes.status, 201);
    assert.equal(shareBody.data.share.permission, 'viewer');
    assert.equal(shareBody.data.share.sharedWith.email, RECIPIENT_EMAIL);
    userShareId = shareBody.data.share.id;

    // 5. Duplicate active share rejected with 409
    const dupRes = await fetch(`${baseUrl}/api/shares`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({
        fileId: sharedPdf.id,
        email: RECIPIENT_EMAIL,
        permission: 'editor',
      }),
    });
    assert.equal(dupRes.status, 409);
  });

  it('8, 9, 10. Allows shared viewer to preview/download, but blocks rename and delete', async () => {
    const [metaRes, previewRes, downloadRes, renameRes, deleteRes] = await Promise.all([
      fetch(`${baseUrl}/api/files/${sharedPdf.id}`, { headers: { Cookie: recipientCookie } }),
      fetch(`${baseUrl}/api/files/${sharedPdf.id}/preview`, { headers: { Cookie: recipientCookie } }),
      fetch(`${baseUrl}/api/files/${sharedPdf.id}/download`, { headers: { Cookie: recipientCookie } }),
      fetch(`${baseUrl}/api/files/${sharedPdf.id}/rename`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: recipientCookie },
        body: JSON.stringify({ originalName: 'viewer-hack.pdf' }),
      }),
      fetch(`${baseUrl}/api/files/${sharedPdf.id}`, {
        method: 'DELETE',
        headers: { Cookie: recipientCookie },
      }),
    ]);

    assert.equal(metaRes.status, 200);
    assert.equal(previewRes.status, 200);
    assert.equal(downloadRes.status, 200);
    assert.equal(renameRes.status, 403);
    assert.equal(deleteRes.status, 403);
  });

  it('6, 11, 12. Updates permission to editor; editor can rename but cannot delete or share', async () => {
    const updateRes = await fetch(`${baseUrl}/api/shares/${userShareId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ permission: 'editor' }),
    });
    const updateBody = await updateRes.json();
    assert.equal(updateRes.status, 200);
    assert.equal(updateBody.data.share.permission, 'editor');

    // Editor CAN rename
    const renameRes = await fetch(`${baseUrl}/api/files/${sharedPdf.id}/rename`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: recipientCookie },
      body: JSON.stringify({ originalName: 'architecture-spec-v2.pdf' }),
    });
    assert.equal(renameRes.status, 200);

    // 11 & 12. Editor CANNOT delete, share with another user, or create link
    const [deleteRes, shareOtherRes, linkRes] = await Promise.all([
      fetch(`${baseUrl}/api/files/${sharedPdf.id}`, {
        method: 'DELETE',
        headers: { Cookie: recipientCookie },
      }),
      fetch(`${baseUrl}/api/shares`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: recipientCookie },
        body: JSON.stringify({ fileId: sharedPdf.id, email: OUTSIDER_EMAIL, permission: 'viewer' }),
      }),
      fetch(`${baseUrl}/api/shares/link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: recipientCookie },
        body: JSON.stringify({ fileId: sharedPdf.id }),
      }),
    ]);

    assert.equal(deleteRes.status, 403);
    assert.equal(shareOtherRes.status, 403);
    assert.equal(linkRes.status, 403);
  });

  it('14, 15. Lists Shared With Me, Shared By Me, and updates Dashboard sharing counts', async () => {
    const [receivedRes, sentRes, ownerDashRes, recipientDashRes] = await Promise.all([
      fetch(`${baseUrl}/api/shares/received?search=architecture`, {
        headers: { Cookie: recipientCookie },
      }),
      fetch(`${baseUrl}/api/shares/sent`, { headers: { Cookie: ownerCookie } }),
      fetch(`${baseUrl}/api/dashboard/stats`, { headers: { Cookie: ownerCookie } }),
      fetch(`${baseUrl}/api/dashboard/stats`, { headers: { Cookie: recipientCookie } }),
    ]);

    const receivedBody = await receivedRes.json();
    const sentBody = await sentRes.json();
    const ownerDash = await ownerDashRes.json();
    const recipientDash = await recipientDashRes.json();

    assert.equal(receivedRes.status, 200);
    assert.equal(receivedBody.data.shares.length, 1);
    assert.equal(receivedBody.data.shares[0].owner.email, OWNER_EMAIL);
    assert.equal(receivedBody.data.shares[0].permission, 'editor');

    assert.equal(sentRes.status, 200);
    assert.equal(sentBody.data.shares.length, 1);
    assert.equal(sentBody.data.shares[0].sharedWith.email, RECIPIENT_EMAIL);
    assert.equal(sentBody.data.shares[0].status, 'active');

    assert.equal(ownerDash.data.sharedByMeCount, 1);
    assert.equal(ownerDash.data.sharedWithMeCount, 0);
    assert.equal(recipientDash.data.sharedWithMeCount, 1);
  });

  it('7, 16, 17. Rejects revoked and expired user shares immediately', async () => {
    // 7 & 16. Revoke user share -> access immediately stops
    const revokeRes = await fetch(`${baseUrl}/api/shares/${userShareId}`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(revokeRes.status, 200);

    const [afterRevokeFileRes, afterRevokeListRes] = await Promise.all([
      fetch(`${baseUrl}/api/files/${sharedPdf.id}`, { headers: { Cookie: recipientCookie } }),
      fetch(`${baseUrl}/api/shares/received`, { headers: { Cookie: recipientCookie } }),
    ]);
    assert.equal(afterRevokeFileRes.status, 404);
    const listBody = await afterRevokeListRes.json();
    assert.equal(listBody.data.shares.length, 0);

    // 17. Expired user share rejected
    const expiredShare = await Share.create({
      fileId: sharedPdf.id,
      ownerId,
      sharedWithUserId: recipientId,
      permission: 'viewer',
      shareType: 'user',
      isActive: true,
      expiresAt: new Date(Date.now() - 60 * 1000),
    });

    const [expiredAccessRes, expiredListRes] = await Promise.all([
      fetch(`${baseUrl}/api/files/${sharedPdf.id}`, { headers: { Cookie: recipientCookie } }),
      fetch(`${baseUrl}/api/shares/received`, { headers: { Cookie: recipientCookie } }),
    ]);
    assert.equal(expiredAccessRes.status, 404);
    assert.equal((await expiredListRes.json()).data.shares.length, 0);

    await Share.deleteOne({ _id: expiredShare._id });
  });

  it('18, 19, 23, 25. Creates secure public link storing only SHA-256 tokenHash, allows public access, and rejects invalid/revoked/expired links', async () => {
    const createLinkRes = await fetch(`${baseUrl}/api/shares/link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ fileId: sharedPdf.id }),
    });
    const linkBody = await createLinkRes.json();

    assert.equal(createLinkRes.status, 201);
    const rawToken = linkBody.data.shareToken;
    const linkId = linkBody.data.share.id;
    assert.ok(rawToken && rawToken.length >= 32);

    // 25. DB stores SHA-256 tokenHash instead of rawToken
    const dbLink = await Share.findById(linkId).select('+tokenHash +passwordHash').lean();
    assert.equal(dbLink.tokenHash, hashShareToken(rawToken));
    assert.notEqual(dbLink.tokenHash, rawToken);

    // 18. Valid public link access without authentication
    const [infoRes, previewRes, downloadRes] = await Promise.all([
      fetch(`${baseUrl}/api/shares/link/${rawToken}`),
      fetch(`${baseUrl}/api/shares/link/${rawToken}/preview`),
      fetch(`${baseUrl}/api/shares/link/${rawToken}/download`),
    ]);
    assert.equal(infoRes.status, 200);
    const infoBody = await infoRes.json();
    assert.equal(infoBody.data.isAuthorized, true);
    assert.equal(infoBody.data.file.originalName, 'architecture-spec-v2.pdf');
    assert.equal('storageKey' in infoBody.data.file, false);
    assert.equal(previewRes.status, 200);
    assert.equal(downloadRes.status, 200);

    // 19. Invalid token rejected with 404
    const invalidRes = await fetch(`${baseUrl}/api/shares/link/invalid-nonexistent-token-123`);
    assert.equal(invalidRes.status, 404);

    // 23. Revoked link rejected with 404
    const revokeLinkRes = await fetch(`${baseUrl}/api/shares/link/${linkId}`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(revokeLinkRes.status, 200);

    const afterRevokeRes = await fetch(`${baseUrl}/api/shares/link/${rawToken}`);
    assert.equal(afterRevokeRes.status, 404);
  });

  it('20, 21, 22, 26. Enforces password protection (bcrypt), hides metadata before verification, and enforces link rate limiting', async () => {
    const linkPassword = 'SecretLinkPass99!';
    const createRes = await fetch(`${baseUrl}/api/shares/link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({
        fileId: sharedPdf.id,
        password: linkPassword,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      }),
    });
    const createBody = await createRes.json();
    assert.equal(createRes.status, 201);

    const rawToken = createBody.data.shareToken;
    const linkId = createBody.data.share.id;
    const dbLink = await Share.findById(linkId).select('+passwordHash').lean();
    assert.ok(dbLink.passwordHash && dbLink.passwordHash !== linkPassword);

    // 20. Metadata is hidden before password verification
    const lockedInfoRes = await fetch(`${baseUrl}/api/shares/link/${rawToken}`);
    const lockedInfo = await lockedInfoRes.json();
    assert.equal(lockedInfoRes.status, 200);
    assert.equal(lockedInfo.data.requiresPassword, true);
    assert.equal(lockedInfo.data.isAuthorized, false);
    assert.equal(lockedInfo.data.file, null);

    const unverifiedDownload = await fetch(`${baseUrl}/api/shares/link/${rawToken}/download`);
    assert.equal(unverifiedDownload.status, 401);

    // 21. Wrong password rejected
    const wrongPassRes = await fetch(`${baseUrl}/api/shares/link/${rawToken}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'WrongPassword!' }),
    });
    assert.equal(wrongPassRes.status, 401);

    // 22. Correct password accepted -> sets HttpOnly unlock cookie allowing preview/download
    const verifyRes = await fetch(`${baseUrl}/api/shares/link/${rawToken}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: linkPassword }),
    });
    const verifyBody = await verifyRes.json();
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyBody.data.isAuthorized, true);
    assert.equal(verifyBody.data.file.originalName, 'architecture-spec-v2.pdf');

    const unlockCookieHeader = verifyRes.headers
      .getSetCookie()
      .find((c) => c.startsWith('cloudvault_share_unlock_'));
    assert.ok(unlockCookieHeader?.includes('HttpOnly'));
    const unlockCookieValue = unlockCookieHeader.split(';')[0];

    const unlockedDownloadRes = await fetch(`${baseUrl}/api/shares/link/${rawToken}/download`, {
      headers: { Cookie: unlockCookieValue },
    });
    assert.equal(unlockedDownloadRes.status, 200);

    // 26. Rate limiting on public share link validation/password attempts
    let rateLimitedStatus = 0;
    for (let i = 0; i < 35; i += 1) {
      const res = await fetch(`${baseUrl}/api/shares/link/${rawToken}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'WrongPassword!' }),
      });
      if (res.status === 429) {
        rateLimitedStatus = res.status;
        break;
      }
    }
    assert.equal(rateLimitedStatus, 429);
  });
});
