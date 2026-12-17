import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { authConfig, validateAuthConfig } from '../src/config/auth.js';
import env from '../src/config/env.js';
import Folder from '../src/models/Folder.model.js';
import User from '../src/models/User.model.js';

const TEST_RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const USER_A_EMAIL = `folder-user-a-${TEST_RUN_ID}@cloudvault.test`;
const USER_B_EMAIL = `folder-user-b-${TEST_RUN_ID}@cloudvault.test`;
const TEST_PASSWORD = 'StrongPassword123!';

let server;
let baseUrl;
let userACookie = '';
let userBCookie = '';
let userAId = '';
let userBId = '';

function extractCookie(setCookieHeaders) {
  for (const header of setCookieHeaders) {
    if (header.startsWith(`${authConfig.cookieName}=`)) {
      return header.split(';')[0];
    }
  }
  return '';
}

async function registerAndGetAuth(name, email) {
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

describe('CloudVault Folder Management & Dashboard APIs', () => {
  before(async () => {
    validateAuthConfig();
    if (!env.mongodbUri) {
      throw new Error('MONGODB_URI is required to run integration tests.');
    }

    // Use a dedicated isolated test database so existing user data is never touched
    await mongoose.connect(env.mongodbUri, { dbName: 'cloudvault_test' });
    await Folder.syncIndexes();

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });

    const userA = await registerAndGetAuth('Folder User A', USER_A_EMAIL);
    const userB = await registerAndGetAuth('Folder User B', USER_B_EMAIL);
    userAId = userA.userId;
    userACookie = userA.cookie;
    userBId = userB.userId;
    userBCookie = userB.cookie;
  });

  after(async () => {
    await Folder.deleteMany({ ownerId: { $in: [userAId, userBId] } });
    await User.deleteMany({ _id: { $in: [userAId, userBId] } });
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  it('1. Rejects unauthenticated requests to folder and dashboard endpoints with 401', async () => {
    const [listRes, createRes, statsRes] = await Promise.all([
      fetch(`${baseUrl}/api/folders`),
      fetch(`${baseUrl}/api/folders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Unauthorized' }),
      }),
      fetch(`${baseUrl}/api/dashboard/stats`),
    ]);

    assert.equal(listRes.status, 401);
    assert.equal(createRes.status, 401);
    assert.equal(statsRes.status, 401);
  });

  it('2. Returns zeroed file stats and 0 totalFolders initially on GET /api/dashboard/stats', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard/stats`, {
      headers: { Cookie: userACookie },
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.deepEqual(body.data, {
      totalFiles: 0,
      totalFolders: 0,
      totalStorageUsed: 0,
      recentFiles: [],
      trashFilesCount: 0,
      trashFoldersCount: 0,
      sharedWithMeCount: 0,
      sharedByMeCount: 0,
      recentShares: [],
    });
  });

  let rootFolderId = '';
  let childFolderId = '';
  let grandchildFolderId = '';

  it('3. Creates a root folder and ignores any client-supplied ownerId', async () => {
    const res = await fetch(`${baseUrl}/api/folders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({
        name: '  Engineering  ',
        ownerId: userBId,
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 201);
    assert.equal(body.success, true);
    assert.equal(body.data.folder.name, 'Engineering');
    assert.equal(body.data.folder.ownerId, userAId);
    assert.equal(body.data.folder.parentFolderId, null);
    assert.equal(body.data.folder.isDeleted, false);

    rootFolderId = body.data.folder.id;
  });

  it('4. Creates nested child and grandchild folders under a valid parent folder', async () => {
    const childRes = await fetch(`${baseUrl}/api/folders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({
        name: 'Architecture',
        parentFolderId: rootFolderId,
      }),
    });
    const childBody = await childRes.json();

    assert.equal(childRes.status, 201);
    assert.equal(childBody.data.folder.parentFolderId, rootFolderId);
    childFolderId = childBody.data.folder.id;

    const grandchildRes = await fetch(`${baseUrl}/api/folders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({
        name: 'Diagrams',
        parentFolderId: childFolderId,
      }),
    });
    const grandchildBody = await grandchildRes.json();

    assert.equal(grandchildRes.status, 201);
    assert.equal(grandchildBody.data.folder.parentFolderId, childFolderId);
    grandchildFolderId = grandchildBody.data.folder.id;
  });

  it('5. Prevents duplicate folder names in the same parent, while allowing the same name in a different parent', async () => {
    const dupRes = await fetch(`${baseUrl}/api/folders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({
        name: 'engineering',
        parentFolderId: null,
      }),
    });
    assert.equal(dupRes.status, 409);

    const sameNameChildRes = await fetch(`${baseUrl}/api/folders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({
        name: 'Engineering',
        parentFolderId: rootFolderId,
      }),
    });
    assert.equal(sameNameChildRes.status, 201);
  });

  it('6. Lists root folders, nested folders by parentFolderId, and supports search', async () => {
    const rootRes = await fetch(`${baseUrl}/api/folders`, {
      headers: { Cookie: userACookie },
    });
    const rootBody = await rootRes.json();
    assert.equal(rootRes.status, 200);
    assert.equal(rootBody.data.folders.length, 1);
    assert.equal(rootBody.data.folders[0].id, rootFolderId);

    const nestedRes = await fetch(`${baseUrl}/api/folders?parentFolderId=${rootFolderId}`, {
      headers: { Cookie: userACookie },
    });
    const nestedBody = await nestedRes.json();
    assert.equal(nestedRes.status, 200);
    assert.equal(nestedBody.data.folders.length, 2);

    const searchRes = await fetch(`${baseUrl}/api/folders?search=Diag`, {
      headers: { Cookie: userACookie },
    });
    const searchBody = await searchRes.json();
    assert.equal(searchRes.status, 200);
    assert.equal(searchBody.data.folders.length, 1);
    assert.equal(searchBody.data.folders[0].id, grandchildFolderId);
  });

  it('7. Retrieves folder details with breadcrumbs and subfolders via GET /api/folders/:id', async () => {
    const res = await fetch(`${baseUrl}/api/folders/${childFolderId}`, {
      headers: { Cookie: userACookie },
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.data.folder.id, childFolderId);
    assert.equal(body.data.breadcrumbs.length, 2);
    assert.equal(body.data.breadcrumbs[0].name, 'Engineering');
    assert.equal(body.data.breadcrumbs[1].name, 'Architecture');
    assert.equal(body.data.subfolders.length, 1);
    assert.equal(body.data.subfolders[0].id, grandchildFolderId);
  });

  it('8. Rejects invalid folder ObjectId with 400 across endpoints', async () => {
    const [getRes, patchRes, deleteRes] = await Promise.all([
      fetch(`${baseUrl}/api/folders/invalid-id`, {
        headers: { Cookie: userACookie },
      }),
      fetch(`${baseUrl}/api/folders/invalid-id`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userACookie,
        },
        body: JSON.stringify({ name: 'Renamed' }),
      }),
      fetch(`${baseUrl}/api/folders/invalid-id`, {
        method: 'DELETE',
        headers: { Cookie: userACookie },
      }),
    ]);

    assert.equal(getRes.status, 400);
    assert.equal(patchRes.status, 400);
    assert.equal(deleteRes.status, 400);
  });

  it('9. Renames a folder, rejects duplicate renames, and blocks moving a folder into itself or descendants', async () => {
    const renameRes = await fetch(`${baseUrl}/api/folders/${childFolderId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({ name: 'System Architecture' }),
    });
    const renameBody = await renameRes.json();
    assert.equal(renameRes.status, 200);
    assert.equal(renameBody.data.folder.name, 'System Architecture');

    // Moving rootFolder into its own grandchild must fail with 400
    const circularRes = await fetch(`${baseUrl}/api/folders/${rootFolderId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({ parentFolderId: grandchildFolderId }),
    });
    assert.equal(circularRes.status, 400);

    // Moving rootFolder into itself must fail with 400
    const selfMoveRes = await fetch(`${baseUrl}/api/folders/${rootFolderId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({ parentFolderId: rootFolderId }),
    });
    assert.equal(selfMoveRes.status, 400);
  });

  it('10. Prevents cross-user folder access, mutation, deletion, and parent folder hijacking', async () => {
    const [getRes, patchRes, deleteRes, createChildRes] = await Promise.all([
      fetch(`${baseUrl}/api/folders/${rootFolderId}`, {
        headers: { Cookie: userBCookie },
      }),
      fetch(`${baseUrl}/api/folders/${rootFolderId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userBCookie,
        },
        body: JSON.stringify({ name: 'Hijacked' }),
      }),
      fetch(`${baseUrl}/api/folders/${rootFolderId}`, {
        method: 'DELETE',
        headers: { Cookie: userBCookie },
      }),
      fetch(`${baseUrl}/api/folders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userBCookie,
        },
        body: JSON.stringify({
          name: 'Sneaky Subfolder',
          parentFolderId: rootFolderId,
        }),
      }),
    ]);

    assert.equal(getRes.status, 404);
    assert.equal(patchRes.status, 404);
    assert.equal(deleteRes.status, 404);
    assert.equal(createChildRes.status, 404);
  });

  it('11. Computes accurate totalFolders per user in GET /api/dashboard/stats', async () => {
    const [statsARes, statsBRes] = await Promise.all([
      fetch(`${baseUrl}/api/dashboard/stats`, { headers: { Cookie: userACookie } }),
      fetch(`${baseUrl}/api/dashboard/stats`, { headers: { Cookie: userBCookie } }),
    ]);

    const statsA = await statsARes.json();
    const statsB = await statsBRes.json();

    assert.equal(statsARes.status, 200);
    assert.equal(statsA.data.totalFolders, 4);
    assert.equal(statsA.data.totalFiles, 0);
    assert.equal(statsA.data.totalStorageUsed, 0);
    assert.deepEqual(statsA.data.recentFiles, []);

    assert.equal(statsBRes.status, 200);
    assert.equal(statsB.data.totalFolders, 0);
  });

  it('12. Soft-deletes non-empty folder hierarchies safely and updates dashboard folder count', async () => {
    const delRes = await fetch(`${baseUrl}/api/folders/${rootFolderId}`, {
      method: 'DELETE',
      headers: { Cookie: userACookie },
    });
    const delBody = await delRes.json();

    assert.equal(delRes.status, 200);
    assert.equal(delBody.success, true);
    assert.equal(delBody.data.deletedCount, 4);

    // Confirm soft deletion in DB (documents preserved with isDeleted: true)
    const deletedDocs = await Folder.find({ ownerId: userAId }).lean();
    assert.equal(deletedDocs.length, 4);
    assert.ok(deletedDocs.every((doc) => doc.isDeleted === true));

    // Confirm no longer accessible via API
    const [getRootRes, getChildRes, statsAfterRes] = await Promise.all([
      fetch(`${baseUrl}/api/folders/${rootFolderId}`, { headers: { Cookie: userACookie } }),
      fetch(`${baseUrl}/api/folders/${grandchildFolderId}`, { headers: { Cookie: userACookie } }),
      fetch(`${baseUrl}/api/dashboard/stats`, { headers: { Cookie: userACookie } }),
    ]);

    assert.equal(getRootRes.status, 404);
    assert.equal(getChildRes.status, 404);
    const statsAfter = await statsAfterRes.json();
    assert.equal(statsAfter.data.totalFolders, 0);
  });
});
