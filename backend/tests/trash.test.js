import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { authConfig, validateAuthConfig } from '../src/config/auth.js';
import env from '../src/config/env.js';
import File from '../src/models/File.model.js';
import Folder from '../src/models/Folder.model.js';
import User from '../src/models/User.model.js';
import { getStorageProvider } from '../src/services/storage/index.js';
import { cleanupExpiredTrash } from '../src/services/trashCleanup.service.js';

const TEST_RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const USER_A_EMAIL = `trash-user-a-${TEST_RUN_ID}@cloudvault.test`;
const USER_B_EMAIL = `trash-user-b-${TEST_RUN_ID}@cloudvault.test`;
const TEST_PASSWORD = 'StrongPassword123!';

const storageProvider = getStorageProvider();

let server;
let baseUrl;
let userACookie = '';
let userBCookie = '';
let userAId = '';
let userBId = '';

const createdStorageKeys = new Set();

function extractCookie(setCookieHeaders) {
  for (const header of setCookieHeaders) {
    if (header.startsWith(`${authConfig.cookieName}=`)) {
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

async function createFolder(cookie, name, parentFolderId = null) {
  const res = await fetch(`${baseUrl}/api/folders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ name, parentFolderId }),
  });
  const body = await res.json();
  assert.equal(res.status, 201);
  return body.data.folder;
}

async function uploadSingleFile(cookie, name, content, mimeType, folderId = null) {
  const form = new FormData();
  if (folderId) form.append('folderId', folderId);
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

  return { file: body.data.file, storageKey: dbDoc.storageKey };
}

describe('CloudVault Trash, Restore & Permanent Deletion APIs', () => {
  before(async () => {
    validateAuthConfig();
    if (!env.mongodbUri) {
      throw new Error('MONGODB_URI is required to run integration tests.');
    }

    await mongoose.connect(env.mongodbUri, { dbName: 'cloudvault_test' });
    await Promise.all([File.syncIndexes(), Folder.syncIndexes()]);

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });

    const userA = await registerUser('Trash User A', USER_A_EMAIL);
    const userB = await registerUser('Trash User B', USER_B_EMAIL);
    userAId = userA.userId;
    userACookie = userA.cookie;
    userBId = userB.userId;
    userBCookie = userB.cookie;
  });

  after(async () => {
    mock.restoreAll();

    const remainingFiles = await File.find({ ownerId: { $in: [userAId, userBId] } })
      .select('+storageKey')
      .lean();
    for (const file of remainingFiles) {
      if (file.storageKey) createdStorageKeys.add(file.storageKey);
    }

    await Promise.allSettled(
      Array.from(createdStorageKeys).map((key) => storageProvider.deleteFile(key))
    );

    await Promise.all([
      File.deleteMany({ ownerId: { $in: [userAId, userBId] } }),
      Folder.deleteMany({ ownerId: { $in: [userAId, userBId] } }),
      User.deleteMany({ _id: { $in: [userAId, userBId] } }),
    ]);

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  it('1. Rejects unauthenticated Trash requests with 401', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    const responses = await Promise.all([
      fetch(`${baseUrl}/api/trash`),
      fetch(`${baseUrl}/api/trash/files`),
      fetch(`${baseUrl}/api/trash/folders`),
      fetch(`${baseUrl}/api/trash/files/${fakeId}/restore`, { method: 'POST' }),
      fetch(`${baseUrl}/api/trash/folders/${fakeId}/restore`, { method: 'POST' }),
      fetch(`${baseUrl}/api/trash/files/${fakeId}/permanent`, { method: 'DELETE' }),
      fetch(`${baseUrl}/api/trash/folders/${fakeId}/permanent`, { method: 'DELETE' }),
      fetch(`${baseUrl}/api/trash/empty`, { method: 'DELETE' }),
    ]);

    for (const res of responses) {
      assert.equal(res.status, 401);
    }
  });

  it('2, 3, 4. Lists only user-owned deleted files and folders without exposing storageKey', async () => {
    const userAFolder = await createFolder(userACookie, 'Projects');
    const userAFile = await uploadSingleFile(
      userACookie,
      'project-plan.txt',
      'plan content',
      'text/plain',
      userAFolder.id
    );
    const userBFolder = await createFolder(userBCookie, 'User B Secret Folder');
    const userBFile = await uploadSingleFile(
      userBCookie,
      'secret-b.txt',
      'b content',
      'text/plain',
      userBFolder.id
    );

    // Delete User A file & folder, and User B file
    assert.equal(
      (await fetch(`${baseUrl}/api/files/${userAFile.file.id}`, { method: 'DELETE', headers: { Cookie: userACookie } })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/folders/${userAFolder.id}`, { method: 'DELETE', headers: { Cookie: userACookie } })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/files/${userBFile.file.id}`, { method: 'DELETE', headers: { Cookie: userBCookie } })).status,
      200
    );

    const [unifiedA, filesA, foldersA, unifiedB] = await Promise.all([
      fetch(`${baseUrl}/api/trash`, { headers: { Cookie: userACookie } }).then((r) => r.json()),
      fetch(`${baseUrl}/api/trash/files?search=project`, { headers: { Cookie: userACookie } }).then((r) => r.json()),
      fetch(`${baseUrl}/api/trash/folders`, { headers: { Cookie: userACookie } }).then((r) => r.json()),
      fetch(`${baseUrl}/api/trash`, { headers: { Cookie: userBCookie } }).then((r) => r.json()),
    ]);

    assert.equal(unifiedA.data.items.length, 2);
    assert.equal(JSON.stringify(unifiedA).includes(userAFile.storageKey), false);
    assert.equal(JSON.stringify(unifiedA).includes('storageKey'), false);

    assert.equal(filesA.data.files.length, 1);
    assert.equal(filesA.data.files[0].id, userAFile.file.id);
    assert.equal(filesA.data.files[0].originalLocation, 'Projects');
    assert.equal(filesA.data.files[0].parentDeleted, true);

    assert.equal(foldersA.data.folders.length, 1);
    assert.equal(foldersA.data.folders[0].id, userAFolder.id);

    assert.equal(unifiedB.data.items.length, 1);
    assert.equal(unifiedB.data.items[0].id, userBFile.file.id);

    // Clean up User A and B items for clean subsequent tests
    await fetch(`${baseUrl}/api/trash/empty`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/trash/empty`, { method: 'DELETE', headers: { Cookie: userBCookie } });
    await fetch(`${baseUrl}/api/folders/${userBFolder.id}`, { method: 'DELETE', headers: { Cookie: userBCookie } });
    await fetch(`${baseUrl}/api/trash/empty`, { method: 'DELETE', headers: { Cookie: userBCookie } });
  });

  it('5, 6, 7, 8. Restores files into active original folder, restores to root if parent deleted, and rejects missing physical storage', async () => {
    const activeParent = await createFolder(userACookie, 'Active Parent');
    const deletedParent = await createFolder(userACookie, 'Deleted Parent');

    const fileInActive = await uploadSingleFile(
      userACookie,
      'keep-folder.txt',
      'hello active',
      'text/plain',
      activeParent.id
    );
    const fileInDeleted = await uploadSingleFile(
      userACookie,
      'orphan-to-root.txt',
      'hello root',
      'text/plain',
      deletedParent.id
    );
    const missingStorageFile = await uploadSingleFile(
      userACookie,
      'missing-disk.txt',
      'gone',
      'text/plain'
    );

    // Soft-delete fileInActive individually, delete deletedParent (cascades to fileInDeleted), soft-delete missingStorageFile
    await fetch(`${baseUrl}/api/files/${fileInActive.file.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/folders/${deletedParent.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/files/${missingStorageFile.file.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });

    // 6. Restore into active original folder
    const restoreActiveRes = await fetch(`${baseUrl}/api/trash/files/${fileInActive.file.id}/restore`, {
      method: 'POST',
      headers: { Cookie: userACookie },
    });
    const restoreActiveBody = await restoreActiveRes.json();
    assert.equal(restoreActiveRes.status, 200);
    assert.equal(restoreActiveBody.data.restoredToRoot, false);
    assert.equal(restoreActiveBody.data.file.folderId, activeParent.id);
    assert.equal(restoreActiveBody.data.file.isDeleted, false);
    assert.equal(restoreActiveBody.data.file.deletedAt, null);

    // 7. Restore when original folder is deleted -> restores to Root
    const restoreOrphanRes = await fetch(`${baseUrl}/api/trash/files/${fileInDeleted.file.id}/restore`, {
      method: 'POST',
      headers: { Cookie: userACookie },
    });
    const restoreOrphanBody = await restoreOrphanRes.json();
    assert.equal(restoreOrphanRes.status, 200);
    assert.equal(restoreOrphanBody.data.restoredToRoot, true);
    assert.equal(restoreOrphanBody.data.file.folderId, null);

    // 8. Missing physical file restore rejection
    await storageProvider.deleteFile(missingStorageFile.storageKey);
    const missingRes = await fetch(`${baseUrl}/api/trash/files/${missingStorageFile.file.id}/restore`, {
      method: 'POST',
      headers: { Cookie: userACookie },
    });
    assert.equal(missingRes.status, 409);

    // Cleanup
    await fetch(`${baseUrl}/api/trash/empty`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/files/${fileInDeleted.file.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/folders/${activeParent.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/trash/empty`, { method: 'DELETE', headers: { Cookie: userACookie } });
  });

  it('9, 10, 11, 12. Restores folder hierarchy + nested batch files, handles conflicts, and protects independently deleted children', async () => {
    const parent = await createFolder(userACookie, 'Workspace');
    const child = await createFolder(userACookie, 'Subfolder', parent.id);
    const independentChild = await createFolder(userACookie, 'Independent Child', parent.id);

    const nestedFile = await uploadSingleFile(
      userACookie,
      'nested-doc.txt',
      'nested data',
      'text/plain',
      child.id
    );
    const independentFile = await uploadSingleFile(
      userACookie,
      'early-deleted.txt',
      'early deleted',
      'text/plain',
      parent.id
    );

    // Independently delete independentChild & independentFile BEFORE deleting parent
    await fetch(`${baseUrl}/api/folders/${independentChild.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/files/${independentFile.file.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });

    // Now delete parent (cascades to child + nestedFile with a NEW deletionBatchId)
    await fetch(`${baseUrl}/api/folders/${parent.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });

    // 11. Create an active folder with conflicting name "Workspace" at root
    const conflictFolder = await createFolder(userACookie, 'Workspace');
    const conflictRestoreRes = await fetch(`${baseUrl}/api/trash/folders/${parent.id}/restore`, {
      method: 'POST',
      headers: { Cookie: userACookie },
    });
    assert.equal(conflictRestoreRes.status, 409);

    // Remove conflict folder so restore can succeed
    await fetch(`${baseUrl}/api/folders/${conflictFolder.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/trash/folders/${conflictFolder.id}/permanent`, { method: 'DELETE', headers: { Cookie: userACookie } });

    // 9 & 10. Restore parent hierarchy
    const restoreRes = await fetch(`${baseUrl}/api/trash/folders/${parent.id}/restore`, {
      method: 'POST',
      headers: { Cookie: userACookie },
    });
    const restoreBody = await restoreRes.json();

    assert.equal(restoreRes.status, 200);
    assert.equal(restoreBody.data.restoredFoldersCount, 2); // parent + child
    assert.equal(restoreBody.data.restoredFilesCount, 1); // nestedFile

    // Verify hierarchy & active file
    const getChildRes = await fetch(`${baseUrl}/api/folders/${child.id}`, { headers: { Cookie: userACookie } });
    assert.equal(getChildRes.status, 200);
    const getFileRes = await fetch(`${baseUrl}/api/files/${nestedFile.file.id}`, { headers: { Cookie: userACookie } });
    assert.equal(getFileRes.status, 200);

    // Retry restore on already-restored folder returns 404 safely
    const retryRestoreRes = await fetch(`${baseUrl}/api/trash/folders/${parent.id}/restore`, {
      method: 'POST',
      headers: { Cookie: userACookie },
    });
    assert.equal(retryRestoreRes.status, 404);

    // 12. Independently deleted child folder & file MUST remain deleted in Trash
    const [indChildDb, indFileDb] = await Promise.all([
      Folder.findById(independentChild.id).lean(),
      File.findById(independentFile.file.id).lean(),
    ]);
    assert.equal(indChildDb.isDeleted, true);
    assert.equal(indFileDb.isDeleted, true);

    // Cleanup
    await fetch(`${baseUrl}/api/folders/${parent.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/trash/empty`, { method: 'DELETE', headers: { Cookie: userACookie } });
  });

  it('13, 14, 15, 16, 17. Enforces permanent deletion, protects active records, and blocks cross-user permanent delete', async () => {
    const activeFolder = await createFolder(userACookie, 'Keep Active Folder');
    const activeFile = await uploadSingleFile(userACookie, 'keep-active.txt', 'stay', 'text/plain');

    const trashFolder = await createFolder(userACookie, 'Permanent Folder');
    const trashSub = await createFolder(userACookie, 'Permanent Sub', trashFolder.id);
    const trashFileInFolder = await uploadSingleFile(
      userACookie,
      'perm-nested.txt',
      'bye nested',
      'text/plain',
      trashSub.id
    );
    const singleTrashFile = await uploadSingleFile(userACookie, 'perm-single.txt', 'bye single', 'text/plain');

    // 15 & 16. Active files & folders MUST NOT be permanently deleted
    const [permActiveFileRes, permActiveFolderRes] = await Promise.all([
      fetch(`${baseUrl}/api/trash/files/${activeFile.file.id}/permanent`, {
        method: 'DELETE',
        headers: { Cookie: userACookie },
      }),
      fetch(`${baseUrl}/api/trash/folders/${activeFolder.id}/permanent`, {
        method: 'DELETE',
        headers: { Cookie: userACookie },
      }),
    ]);
    assert.equal(permActiveFileRes.status, 404);
    assert.equal(permActiveFolderRes.status, 404);
    assert.equal(await storageProvider.fileExists(activeFile.storageKey), true);

    // Soft delete target items
    await fetch(`${baseUrl}/api/files/${singleTrashFile.file.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/folders/${trashFolder.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });

    // 17. Cross-user permanent delete & restore rejected with 404
    const [crossFileDel, crossFolderDel, crossRestore] = await Promise.all([
      fetch(`${baseUrl}/api/trash/files/${singleTrashFile.file.id}/permanent`, {
        method: 'DELETE',
        headers: { Cookie: userBCookie },
      }),
      fetch(`${baseUrl}/api/trash/folders/${trashFolder.id}/permanent`, {
        method: 'DELETE',
        headers: { Cookie: userBCookie },
      }),
      fetch(`${baseUrl}/api/trash/files/${singleTrashFile.file.id}/restore`, {
        method: 'POST',
        headers: { Cookie: userBCookie },
      }),
    ]);
    assert.equal(crossFileDel.status, 404);
    assert.equal(crossFolderDel.status, 404);
    assert.equal(crossRestore.status, 404);

    // 13. Permanent file deletion removes DB doc & physical storage
    const permFileRes = await fetch(`${baseUrl}/api/trash/files/${singleTrashFile.file.id}/permanent`, {
      method: 'DELETE',
      headers: { Cookie: userACookie },
    });
    assert.equal(permFileRes.status, 200);
    assert.equal(await File.findById(singleTrashFile.file.id), null);
    assert.equal(await storageProvider.fileExists(singleTrashFile.storageKey), false);

    // 14. Permanent folder deletion removes folder hierarchy, nested files, & physical storage
    const permFolderRes = await fetch(`${baseUrl}/api/trash/folders/${trashFolder.id}/permanent`, {
      method: 'DELETE',
      headers: { Cookie: userACookie },
    });
    const permFolderBody = await permFolderRes.json();
    assert.equal(permFolderRes.status, 200);
    assert.equal(permFolderBody.data.deletedFoldersCount, 2);
    assert.equal(permFolderBody.data.deletedFilesCount, 1);
    assert.equal(await Folder.findById(trashFolder.id), null);
    assert.equal(await Folder.findById(trashSub.id), null);
    assert.equal(await File.findById(trashFileInFolder.file.id), null);
    assert.equal(await storageProvider.fileExists(trashFileInFolder.storageKey), false);

    // Clean up active items
    await fetch(`${baseUrl}/api/files/${activeFile.file.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/folders/${activeFolder.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/trash/empty`, { method: 'DELETE', headers: { Cookie: userACookie } });
  });

  it('18, 19, 21. Empties Trash, handles partial storage cleanup failures safely, and updates Dashboard Trash statistics', async () => {
    const activeFile = await uploadSingleFile(userACookie, 'active-dash.txt', '12345', 'text/plain');
    const trashFile1 = await uploadSingleFile(userACookie, 'trash-1.txt', '1234567890', 'text/plain');
    const trashFile2 = await uploadSingleFile(userACookie, 'trash-2.txt', '1234', 'text/plain');
    const trashFolder = await createFolder(userACookie, 'Trash Dash Folder');

    await fetch(`${baseUrl}/api/files/${trashFile1.file.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/files/${trashFile2.file.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/folders/${trashFolder.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });

    // 21. Dashboard Trash statistics & active storage exclusion
    const statsRes = await fetch(`${baseUrl}/api/dashboard/stats`, { headers: { Cookie: userACookie } });
    const statsBody = await statsRes.json();
    assert.equal(statsRes.status, 200);
    assert.equal(statsBody.data.totalFiles, 1);
    assert.equal(statsBody.data.totalStorageUsed, 5); // excludes deleted files
    assert.equal(statsBody.data.trashFilesCount, 2);
    assert.equal(statsBody.data.trashFoldersCount, 1);

    // 19. Simulate partial storage failure on trashFile2 during Empty Trash
    const originalDelete = storageProvider.deleteFile.bind(storageProvider);
    const deleteMock = mock.method(storageProvider, 'deleteFile', async (key) => {
      if (key === trashFile2.storageKey) {
        throw new Error('Simulated EACCES disk failure');
      }
      return originalDelete(key);
    });

    try {
      const partialEmptyRes = await fetch(`${baseUrl}/api/trash/empty`, {
        method: 'DELETE',
        headers: { Cookie: userACookie },
      });
      const partialEmptyBody = await partialEmptyRes.json();
      assert.equal(partialEmptyRes.status, 200);
      assert.equal(partialEmptyBody.data.deletedFilesCount, 1);
      assert.equal(partialEmptyBody.data.failedFilesCount, 1);
      assert.equal(partialEmptyBody.data.deletedFoldersCount, 1);

      // Failed file metadata MUST remain with storageCleanupPending: true
      const retainedFile = await File.findById(trashFile2.file.id)
        .select('+storageCleanupPending')
        .lean();
      assert.ok(retainedFile);
      assert.equal(retainedFile.storageCleanupPending, true);
    } finally {
      deleteMock.mock.restore();
    }

    // 18. Retry Empty Trash once storage recovers -> cleans up remaining file & leaves activeFile intact
    const retryEmptyRes = await fetch(`${baseUrl}/api/trash/empty`, {
      method: 'DELETE',
      headers: { Cookie: userACookie },
    });
    const retryEmptyBody = await retryEmptyRes.json();
    assert.equal(retryEmptyRes.status, 200);
    assert.equal(retryEmptyBody.data.deletedFilesCount, 1);
    assert.equal(retryEmptyBody.data.failedFilesCount, 0);
    assert.equal(await File.findById(activeFile.file.id) !== null, true);

    // Final cleanup of activeFile
    await fetch(`${baseUrl}/api/files/${activeFile.file.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/trash/empty`, { method: 'DELETE', headers: { Cookie: userACookie } });
  });

  it('20. Retention cleanup service removes only expired trashed records and preserves recent and active records', async () => {
    const activeOldFile = await uploadSingleFile(userACookie, 'active-old.txt', 'active', 'text/plain');
    const recentTrashFile = await uploadSingleFile(userACookie, 'recent-trash.txt', 'recent', 'text/plain');
    const expiredTrashFolder = await createFolder(userACookie, 'Expired Folder');
    const expiredTrashFile = await uploadSingleFile(
      userACookie,
      'expired-trash.txt',
      'expired',
      'text/plain',
      expiredTrashFolder.id
    );

    await fetch(`${baseUrl}/api/files/${recentTrashFile.file.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/folders/${expiredTrashFolder.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });

    const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    await File.updateOne({ _id: expiredTrashFile.file.id }, { $set: { deletedAt: fortyDaysAgo } });
    await Folder.updateOne({ _id: expiredTrashFolder.id }, { $set: { deletedAt: fortyDaysAgo } });
    // Even if active file has an old createdAt, cleanup must never delete isDeleted: false
    await File.updateOne({ _id: activeOldFile.file.id }, { $set: { createdAt: fortyDaysAgo } });

    const summary = await cleanupExpiredTrash({ retentionDays: 30, batchSize: 10 });
    assert.ok(summary.deletedFilesCount >= 1);
    assert.ok(summary.deletedFoldersCount >= 1);

    assert.equal(await File.findById(expiredTrashFile.file.id), null);
    assert.equal(await Folder.findById(expiredTrashFolder.id), null);
    assert.equal(await storageProvider.fileExists(expiredTrashFile.storageKey), false);

    // Recent trash and active files remain intact
    assert.ok(await File.findById(recentTrashFile.file.id));
    assert.ok(await File.findById(activeOldFile.file.id));

    // Final cleanup
    await fetch(`${baseUrl}/api/files/${activeOldFile.file.id}`, { method: 'DELETE', headers: { Cookie: userACookie } });
    await fetch(`${baseUrl}/api/trash/empty`, { method: 'DELETE', headers: { Cookie: userACookie } });
  });
});
