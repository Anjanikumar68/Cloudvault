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

const TEST_RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const USER_A_EMAIL = `file-user-a-${TEST_RUN_ID}@cloudvault.test`;
const USER_B_EMAIL = `file-user-b-${TEST_RUN_ID}@cloudvault.test`;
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

async function createFolderForUser(cookie, name, parentFolderId = null) {
  const res = await fetch(`${baseUrl}/api/folders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({ name, parentFolderId }),
  });
  const body = await res.json();
  assert.equal(res.status, 201);
  return body.data.folder;
}

describe('CloudVault File Management & Local Storage APIs', () => {
  let userAFolder;
  let userANestedFolder;
  let userBFolder;
  let deletedFolder;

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

    const userA = await registerUser('File User A', USER_A_EMAIL);
    const userB = await registerUser('File User B', USER_B_EMAIL);
    userAId = userA.userId;
    userACookie = userA.cookie;
    userBId = userB.userId;
    userBCookie = userB.cookie;

    userAFolder = await createFolderForUser(userACookie, 'Reports');
    userANestedFolder = await createFolderForUser(userACookie, 'Q4', userAFolder.id);
    userBFolder = await createFolderForUser(userBCookie, 'User B Private');
    deletedFolder = await createFolderForUser(userACookie, 'To Delete');

    const delFolderRes = await fetch(`${baseUrl}/api/folders/${deletedFolder.id}`, {
      method: 'DELETE',
      headers: { Cookie: userACookie },
    });
    assert.equal(delFolderRes.status, 200);
  });

  after(async () => {
    mock.restoreAll();

    const userFiles = await File.find({ ownerId: { $in: [userAId, userBId] } })
      .select('+storageKey')
      .lean();
    for (const file of userFiles) {
      if (file.storageKey) {
        createdStorageKeys.add(file.storageKey);
      }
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

  it('1. Rejects unauthenticated file upload with 401', async () => {
    const form = new FormData();
    form.append('files', new globalThis.File(['hello'], 'note.txt', { type: 'text/plain' }));

    const res = await fetch(`${baseUrl}/api/files/upload`, {
      method: 'POST',
      body: form,
    });
    assert.equal(res.status, 401);
  });

  let pdfFileId = '';
  let pdfStorageKey = '';
  let txtFileId = '';

  it('2. Uploads valid PDF and TXT files, stores UUID disk keys, and hides internal paths', async () => {
    const pdfForm = new FormData();
    pdfForm.append('folderId', userAFolder.id);
    pdfForm.append(
      'files',
      new globalThis.File(['%PDF-1.4 sample content'], '../malicious/report.pdf', {
        type: 'application/pdf',
      })
    );

    const pdfRes = await fetch(`${baseUrl}/api/files/upload`, {
      method: 'POST',
      headers: { Cookie: userACookie },
      body: pdfForm,
    });
    const pdfBody = await pdfRes.json();

    assert.equal(pdfRes.status, 201);
    assert.equal(pdfBody.success, true);
    assert.equal(pdfBody.data.file.originalName, 'report.pdf');
    assert.equal(pdfBody.data.file.extension, 'pdf');
    assert.equal(pdfBody.data.file.mimeType, 'application/pdf');
    assert.equal(pdfBody.data.file.ownerId, userAId);
    assert.equal(pdfBody.data.file.folderId, userAFolder.id);
    assert.equal('storageKey' in pdfBody.data.file, false);

    pdfFileId = pdfBody.data.file.id;
    const dbPdf = await File.findById(pdfFileId).select('+storageKey').lean();
    assert.ok(dbPdf?.storageKey);
    assert.notEqual(dbPdf.storageKey, 'report.pdf');
    createdStorageKeys.add(dbPdf.storageKey);
    pdfStorageKey = dbPdf.storageKey;
    assert.equal(await storageProvider.fileExists(pdfStorageKey), true);

    // Also upload a root-level TXT file
    const txtForm = new FormData();
    txtForm.append(
      'files',
      new globalThis.File(['CloudVault plain text'], 'readme.txt', { type: 'text/plain' })
    );
    const txtRes = await fetch(`${baseUrl}/api/files/upload`, {
      method: 'POST',
      headers: { Cookie: userACookie },
      body: txtForm,
    });
    const txtBody = await txtRes.json();
    assert.equal(txtRes.status, 201);
    assert.equal(txtBody.data.file.folderId, null);
    txtFileId = txtBody.data.file.id;
  });

  it('3. Rejects unsupported file types and mismatched MIME types', async () => {
    const exeForm = new FormData();
    exeForm.append(
      'files',
      new globalThis.File(['MZ'], 'payload.exe', { type: 'application/x-msdownload' })
    );
    const exeRes = await fetch(`${baseUrl}/api/files/upload`, {
      method: 'POST',
      headers: { Cookie: userACookie },
      body: exeForm,
    });
    assert.equal(exeRes.status, 400);

    // Spoofed MIME mismatch (.pdf extension with text/plain MIME)
    const spoofForm = new FormData();
    spoofForm.append(
      'files',
      new globalThis.File(['fake'], 'spoof.pdf', { type: 'text/plain' })
    );
    const spoofRes = await fetch(`${baseUrl}/api/files/upload`, {
      method: 'POST',
      headers: { Cookie: userACookie },
      body: spoofForm,
    });
    assert.equal(spoofRes.status, 400);
  });

  it('4. Rejects files exceeding the configured max size limit with 413', async () => {
    const oversizedBuffer = Buffer.alloc(11 * 1024 * 1024, 65);
    const form = new FormData();
    form.append(
      'files',
      new globalThis.File([oversizedBuffer], 'large.txt', { type: 'text/plain' })
    );

    const res = await fetch(`${baseUrl}/api/files/upload`, {
      method: 'POST',
      headers: { Cookie: userACookie },
      body: form,
    });
    assert.equal(res.status, 413);
  });

  it('5. Rejects upload into another user folder and cleans up any temporary upload', async () => {
    const deleteSpy = mock.method(storageProvider, 'deleteFile');

    try {
      const form = new FormData();
      form.append('folderId', userBFolder.id);
      form.append('files', new globalThis.File(['secret'], 'steal.txt', { type: 'text/plain' }));

      const res = await fetch(`${baseUrl}/api/files/upload`, {
        method: 'POST',
        headers: { Cookie: userACookie },
        body: form,
      });
      assert.equal(res.status, 404);
      assert.equal(deleteSpy.mock.callCount(), 1);

      const cleanedKey = deleteSpy.mock.calls[0].arguments[0];
      assert.ok(cleanedKey);
      assert.equal(await storageProvider.fileExists(cleanedKey), false);
    } finally {
      deleteSpy.mock.restore();
    }
  });

  it('6. Rejects upload into a deleted folder', async () => {
    const form = new FormData();
    form.append('folderId', deletedFolder.id);
    form.append('files', new globalThis.File(['data'], 'orphan.txt', { type: 'text/plain' }));

    const res = await fetch(`${baseUrl}/api/files/upload`, {
      method: 'POST',
      headers: { Cookie: userACookie },
      body: form,
    });
    assert.equal(res.status, 404);
  });

  it('7. Lists files with root and folderId filtering', async () => {
    const rootRes = await fetch(`${baseUrl}/api/files?folderId=null`, {
      headers: { Cookie: userACookie },
    });
    const rootBody = await rootRes.json();
    assert.equal(rootRes.status, 200);
    assert.equal(rootBody.data.files.length, 1);
    assert.equal(rootBody.data.files[0].id, txtFileId);

    const folderRes = await fetch(`${baseUrl}/api/files?folderId=${userAFolder.id}`, {
      headers: { Cookie: userACookie },
    });
    const folderBody = await folderRes.json();
    assert.equal(folderRes.status, 200);
    assert.equal(folderBody.data.files.length, 1);
    assert.equal(folderBody.data.files[0].id, pdfFileId);
  });

  it('8. Supports search and pagination on GET /api/files', async () => {
    // Upload an extra file for pagination testing
    const extraForm = new FormData();
    extraForm.append('files', new globalThis.File(['img'], 'photo.png', { type: 'image/png' }));
    const extraRes = await fetch(`${baseUrl}/api/files/upload`, {
      method: 'POST',
      headers: { Cookie: userACookie },
      body: extraForm,
    });
    assert.equal(extraRes.status, 201);

    const page1Res = await fetch(`${baseUrl}/api/files?folderId=all&page=1&limit=2&sortBy=name&sortOrder=asc`, {
      headers: { Cookie: userACookie },
    });
    const page1Body = await page1Res.json();
    assert.equal(page1Res.status, 200);
    assert.equal(page1Body.data.files.length, 2);
    assert.equal(page1Body.data.pagination.total, 3);
    assert.equal(page1Body.data.pagination.hasMore, true);

    const searchRes = await fetch(`${baseUrl}/api/files?search=report`, {
      headers: { Cookie: userACookie },
    });
    const searchBody = await searchRes.json();
    assert.equal(searchRes.status, 200);
    assert.equal(searchBody.data.files.length, 1);
    assert.equal(searchBody.data.files[0].id, pdfFileId);
  });

  it('9. Rejects cross-user file metadata access with 404', async () => {
    const res = await fetch(`${baseUrl}/api/files/${pdfFileId}`, {
      headers: { Cookie: userBCookie },
    });
    assert.equal(res.status, 404);
  });

  it('10. Enforces download authorization and sets safe Content-Disposition headers', async () => {
    const unauthRes = await fetch(`${baseUrl}/api/files/${pdfFileId}/download`);
    assert.equal(unauthRes.status, 401);

    const crossUserRes = await fetch(`${baseUrl}/api/files/${pdfFileId}/download`, {
      headers: { Cookie: userBCookie },
    });
    assert.equal(crossUserRes.status, 404);

    const validRes = await fetch(`${baseUrl}/api/files/${pdfFileId}/download`, {
      headers: { Cookie: userACookie },
    });
    assert.equal(validRes.status, 200);
    assert.ok(validRes.headers.get('content-disposition')?.includes('attachment;'));
    assert.equal(validRes.headers.get('x-content-type-options'), 'nosniff');
    const content = await validRes.text();
    assert.equal(content, '%PDF-1.4 sample content');
  });

  it('11. Enforces preview authorization and restricts preview to PDF and images', async () => {
    const crossUserRes = await fetch(`${baseUrl}/api/files/${pdfFileId}/preview`, {
      headers: { Cookie: userBCookie },
    });
    assert.equal(crossUserRes.status, 404);

    const unsupportedRes = await fetch(`${baseUrl}/api/files/${txtFileId}/preview`, {
      headers: { Cookie: userACookie },
    });
    assert.equal(unsupportedRes.status, 400);

    const pdfPreviewRes = await fetch(`${baseUrl}/api/files/${pdfFileId}/preview`, {
      headers: { Cookie: userACookie },
    });
    assert.equal(pdfPreviewRes.status, 200);
    assert.ok(pdfPreviewRes.headers.get('content-disposition')?.includes('inline;'));
  });

  it('12. Renames file metadata only without changing physical storage key', async () => {
    const res = await fetch(`${baseUrl}/api/files/${pdfFileId}/rename`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({ originalName: 'Q4_Final_Report.pdf' }),
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.data.file.originalName, 'Q4_Final_Report.pdf');

    const dbFile = await File.findById(pdfFileId).select('+storageKey').lean();
    assert.equal(dbFile.storageKey, pdfStorageKey);
  });

  it('13. Moves file to another owned folder and to root', async () => {
    const moveRes = await fetch(`${baseUrl}/api/files/${txtFileId}/move`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({ folderId: userANestedFolder.id }),
    });
    const moveBody = await moveRes.json();
    assert.equal(moveRes.status, 200);
    assert.equal(moveBody.data.file.folderId, userANestedFolder.id);

    const moveRootRes = await fetch(`${baseUrl}/api/files/${txtFileId}/move`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({ folderId: null }),
    });
    const moveRootBody = await moveRootRes.json();
    assert.equal(moveRootRes.status, 200);
    assert.equal(moveRootBody.data.file.folderId, null);
  });

  it('14. Rejects moving file into another user folder or deleted folder', async () => {
    const [crossRes, delRes] = await Promise.all([
      fetch(`${baseUrl}/api/files/${pdfFileId}/move`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userACookie,
        },
        body: JSON.stringify({ folderId: userBFolder.id }),
      }),
      fetch(`${baseUrl}/api/files/${pdfFileId}/move`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userACookie,
        },
        body: JSON.stringify({ folderId: deletedFolder.id }),
      }),
    ]);

    assert.equal(crossRes.status, 404);
    assert.equal(delRes.status, 404);
  });

  it('15 & 16. Soft-deletes a file to Trash and cleans up physical storage on permanent delete', async () => {
    const dbBefore = await File.findById(txtFileId).select('+storageKey').lean();
    assert.equal(await storageProvider.fileExists(dbBefore.storageKey), true);

    const delRes = await fetch(`${baseUrl}/api/files/${txtFileId}`, {
      method: 'DELETE',
      headers: { Cookie: userACookie },
    });
    assert.equal(delRes.status, 200);

    const dbAfter = await File.findById(txtFileId).select('+storageKey').lean();
    assert.equal(dbAfter.isDeleted, true);
    assert.ok(dbAfter.deletedAt);
    assert.equal(await storageProvider.fileExists(dbBefore.storageKey), true);

    const getRes = await fetch(`${baseUrl}/api/files/${txtFileId}`, {
      headers: { Cookie: userACookie },
    });
    assert.equal(getRes.status, 404);

    const permRes = await fetch(`${baseUrl}/api/trash/files/${txtFileId}/permanent`, {
      method: 'DELETE',
      headers: { Cookie: userACookie },
    });
    assert.equal(permRes.status, 200);
    assert.equal(await storageProvider.fileExists(dbBefore.storageKey), false);
  });

  it('17. Updates Dashboard statistics with actual MongoDB file counts, storage size, and recentFiles', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard/stats`, {
      headers: { Cookie: userACookie },
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.data.totalFiles, 2);
    assert.equal(body.data.totalFolders, 2);
    assert.equal(body.data.totalStorageUsed, 26); // 23 bytes PDF + 3 bytes PNG
    assert.equal(body.data.recentFiles.length, 2);
    assert.equal('storageKey' in body.data.recentFiles[0], false);
  });

  it('18. Soft-deletes nested files on folder delete and cleans up physical storage on permanent folder delete', async () => {
    const nestedForm = new FormData();
    nestedForm.append('folderId', userANestedFolder.id);
    nestedForm.append(
      'files',
      new globalThis.File(['nested file content'], 'nested.txt', { type: 'text/plain' })
    );
    const uploadRes = await fetch(`${baseUrl}/api/files/upload`, {
      method: 'POST',
      headers: { Cookie: userACookie },
      body: nestedForm,
    });
    const uploadBody = await uploadRes.json();
    assert.equal(uploadRes.status, 201);

    const nestedFileId = uploadBody.data.file.id;
    const nestedDbFile = await File.findById(nestedFileId).select('+storageKey').lean();
    assert.equal(await storageProvider.fileExists(nestedDbFile.storageKey), true);

    const delFolderRes = await fetch(`${baseUrl}/api/folders/${userAFolder.id}`, {
      method: 'DELETE',
      headers: { Cookie: userACookie },
    });
    const delFolderBody = await delFolderRes.json();
    assert.equal(delFolderRes.status, 200);
    assert.equal(delFolderBody.data.deletedCount, 2);
    assert.equal(delFolderBody.data.deletedFilesCount, 2);

    // Files are soft-deleted (hidden from active API) and preserved on disk until permanent delete
    const checkNestedFile = await fetch(`${baseUrl}/api/files/${nestedFileId}`, {
      headers: { Cookie: userACookie },
    });
    assert.equal(checkNestedFile.status, 404);
    assert.equal(await storageProvider.fileExists(nestedDbFile.storageKey), true);

    const permFolderRes = await fetch(`${baseUrl}/api/trash/folders/${userAFolder.id}/permanent`, {
      method: 'DELETE',
      headers: { Cookie: userACookie },
    });
    assert.equal(permFolderRes.status, 200);
    assert.equal(await storageProvider.fileExists(nestedDbFile.storageKey), false);
    assert.equal(await storageProvider.fileExists(pdfStorageKey), false);
  });

  it('19. Cleans up physical file from disk if MongoDB insertion fails after upload', async () => {
    let capturedStorageKey = '';
    const createMock = mock.method(File, 'create', async (docs) => {
      const firstDoc = Array.isArray(docs) ? docs[0] : docs;
      capturedStorageKey = firstDoc?.storageKey || '';
      throw new Error('Simulated database failure');
    });

    try {
      const form = new FormData();
      form.append(
        'files',
        new globalThis.File(['cleanup check'], 'rollback.txt', { type: 'text/plain' })
      );

      const res = await fetch(`${baseUrl}/api/files/upload`, {
        method: 'POST',
        headers: { Cookie: userACookie },
        body: form,
      });
      assert.equal(res.status, 500);
    } finally {
      createMock.mock.restore();
    }

    assert.ok(capturedStorageKey);
    assert.equal(await storageProvider.fileExists(capturedStorageKey), false);
  });
});
