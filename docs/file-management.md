# CloudVault File Management & Storage Documentation

## 1. Architecture

CloudVault separates HTTP controllers, validation, business logic, database models, and physical storage:

- **Controllers** (`backend/src/controllers/file.controller.js`) parse validated request parameters and stream responses.
- **Validators** (`backend/src/validators/file.validator.js`) sanitize filenames, validate ObjectIds, and enforce extension + MIME matching.
- **Services** (`backend/src/services/file.service.js`) coordinate ownership verification, MongoDB persistence, and storage provider calls.
- **Storage Abstraction** (`backend/src/services/storage/`):
  - `StorageProvider.js` defines the provider contract (`getUploadDirectory`, `generateStorageKey`, `resolveDownloadPath`, `fileExists`, `createReadStream`, `deleteFile`).
  - `LocalStorageProvider.js` implements local disk storage under `backend/storage/uploads/`.
  - `index.js` exports `getStorageProvider()` factory so controllers never depend directly on filesystem APIs.

## 2. Storage Strategy

- Uploaded files are stored in `backend/storage/uploads/`, completely outside `frontend/` and never mounted via `express.static`.
- Physical filenames are generated using `crypto.randomUUID()` + validated extension (`storageKey`), never the client's original filename.
- Original filenames are sanitized and stored strictly as metadata (`originalName`) in MongoDB.
- `storageKey` and internal filesystem paths are excluded (`select: false` / omitted in `toJSON`) from API responses.

## 3. Supported File Types & Size Configuration

- **Supported Extensions & MIME Types**:
  - Documents: `pdf`, `txt`, `doc`, `docx`, `xls`, `xlsx`, `ppt`, `pptx`
  - Images: `png`, `jpg`, `jpeg`, `webp`
- **Previewable MIME Types**: `application/pdf`, `image/png`, `image/jpeg`, `image/webp`.
- **Configuration** (`backend/.env`):
  - `MAX_FILE_SIZE_MB=10` (default `10` MB per file; max `10` files per upload request)
  - `STORAGE_PROVIDER=local`

## 4. API Documentation (All Authenticated)

All `/api/files/*` endpoints require a valid HttpOnly JWT cookie (`authenticate`). `ownerId` is always derived from `req.user.id`.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/files/upload` | Uploads 1–10 files (`files` or `file` multipart field) with optional `folderId`. Rate limited (`uploadRateLimiter`). |
| `GET` | `/api/files` | Lists active file metadata with `folderId` (`null`, `all`, or ID), `search`, `page`, `limit`, `sortBy` (`name`, `size`, `createdAt`), and `sortOrder`. |
| `GET` | `/api/files/:id` | Returns file metadata if owned by current user (`404` otherwise). |
| `GET` | `/api/files/:id/download` | Streams file with safe `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`. |
| `GET` | `/api/files/:id/preview` | Streams PDF/image files inline (`Content-Disposition: inline`) for authenticated owner. |
| `PATCH` | `/api/files/:id/rename` | Updates `originalName` metadata only (`storageKey` on disk is unchanged). |
| `PATCH` | `/api/files/:id/move` | Moves file to another active owned folder or root (`folderId: null`). |
| `DELETE` | `/api/files/:id` | Soft-deletes metadata first (`isDeleted: true`) and removes the physical file; sets `storageCleanupPending: true` if disk cleanup fails. |

## 5. Folder Deletion Behavior

When `DELETE /api/folders/:id` is called:

1. All active nested descendant folders owned by `req.user.id` are collected via breadth-first traversal.
2. Folders are soft-deleted (`isDeleted: true`).
3. All active files located in any of those folders (`folderId: { $in: idsToDelete }`) are soft-deleted (`isDeleted: true`) so no active files remain pointing to deleted folders.
4. Physical storage cleanup is executed for those files; any failed disk unlink flags `storageCleanupPending: true` so orphaned files remain tracked.

## 6. Security Decisions & Limitations

- Every file endpoint enforces cookie JWT authentication (`401`) and owner-scoped queries (`404` on cross-user access to prevent IDOR enumeration).
- Path traversal (`../`), null bytes, control characters, and raw client `ownerId` / `storageKey` / `size` overrides are blocked.
- Downloads and previews send `X-Content-Type-Options: nosniff` and sanitized RFC 5987 `Content-Disposition` headers.
- **Important Limitation**: Local extension + MIME type validation protects against accidental or mismatched uploads, **not** malicious payloads inside valid file containers. It is **not** a replacement for dedicated antivirus/malware scanning (e.g., ClamAV or cloud malware scanning) in production.

## 7. Testing Instructions

```bash
# Run all backend integration tests (Auth + Folders/Dashboard + Files)
npm test --prefix backend

# Run frontend lint and production build
npm run lint --prefix frontend
npm run build --prefix frontend
```

Tests run against the isolated `cloudvault_test` database and clean up all test database records and physical test files automatically.

## 8. Future AWS S3 Migration Plan

1. Implement `S3StorageProvider` extending `StorageProvider` (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`).
2. Add `STORAGE_PROVIDER=s3`, `AWS_REGION`, and `AWS_S3_BUCKET` to `backend/src/config/env.js` and `storage.js`.
3. Update `getStorageProvider()` in `backend/src/services/storage/index.js` to return `S3StorageProvider` when `STORAGE_PROVIDER=s3`.
4. Support direct-to-S3 pre-signed upload/download URLs while keeping existing `File` metadata (`storageKey`, `storageProvider: 's3'`) and controller APIs intact.
