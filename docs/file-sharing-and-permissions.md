# CloudVault File Sharing & Permissions Documentation

## 1. Data Model (`backend/src/models/Share.model.js`)

- `fileId` (`ObjectId` ref `File`, required)
- `ownerId` (`ObjectId` ref `User`, required — derived strictly from `req.user.id`)
- `sharedWithUserId` (`ObjectId` ref `User`, nullable for link shares)
- `permission` (`"viewer" | "editor"`, default `"viewer"`)
- `shareType` (`"user" | "link"`, required)
- `tokenHash` (`String`, `select: false` — SHA-256 hex digest for link shares)
- `expiresAt` (`Date`, optional)
- `passwordHash` (`String`, `select: false` — bcrypt hash when link password is enabled)
- `isActive` (`Boolean`, default `true`)
- `revokedAt` (`Date`, default `null`)

**Indexes:**
- Partial unique index `{ fileId: 1, sharedWithUserId: 1, shareType: 1 }` where `shareType: 'user', isActive: true` prevents duplicate active user shares.
- Partial unique index `{ tokenHash: 1 }` where `shareType: 'link', tokenHash: { $type: 'string' }` speeds up public token lookup.
- Query indexes for `received` (`sharedWithUserId`, `shareType`, `isActive`, `createdAt`) and `sent` (`ownerId`, `isActive`, `createdAt`).

## 2. Permission Matrix

Enforced centrally in `backend/src/services/fileAccess.service.js`:

| Action | Owner | Shared Editor | Shared Viewer | Public Link Visitor | Unshared User |
| :--- | :--- | :--- | :--- | :--- | :--- |
| View metadata | Yes | Yes | Yes | Yes (after password if set) | No (`404`) |
| Preview (PDF / image) | Yes | Yes | Yes | Yes (after password if set) | No (`404`) |
| Download | Yes | Yes | Yes | Yes (after password if set) | No (`404`) |
| Rename file | Yes | Yes | No (`403`) | No | No (`404`) |
| Move file | Yes | No (`403`) | No (`403`) | No | No (`404`) |
| Soft delete / Trash | Yes | No (`403`) | No (`403`) | No | No (`404`) |
| Manage shares & links | Yes | No (`403`) | No (`403`) | No | No (`404`) |

## 3. API Documentation

### Authenticated Endpoints (`authenticate`)
- `POST /api/shares` — Share file with registered active user `{ fileId, email, permission }`
- `PATCH /api/shares/:id` — Update share permission `{ permission: "viewer" | "editor" }` (owner-only)
- `DELETE /api/shares/:id` — Revoke user share access (owner-only)
- `GET /api/shares/file/:fileId` — List user shares and link shares for an owned file
- `GET /api/shares/users/search?q=<email>` — Search active registered users by email
- `GET /api/shares/received` — Paginated, searchable, sortable Shared With Me listing
- `GET /api/shares/sent` — Paginated, searchable Shared By Me listing (`shareType`: `all | user | link`)
- `POST /api/shares/link` — Generate viewer-only shareable link `{ fileId, expiresAt?, password? }` (owner-only; raw token returned once)
- `DELETE /api/shares/link/:id` — Revoke a shareable link (owner-only)

### Public Link Endpoints (`shareLinkRateLimiter`: 30 req / 15 min per IP)
- `GET /api/shares/link/:token` — Validates token; hides file metadata when `requiresPassword` is true until verified
- `POST /api/shares/link/:token/verify` — Verifies link password (`bcrypt`) and sets an `HttpOnly` signed unlock proof cookie scoped to `/api/shares/link`
- `GET /api/shares/link/:token/preview` — Streams inline PDF/image preview
- `GET /api/shares/link/:token/download` — Streams attachment download with `X-Content-Type-Options: nosniff`

## 4. Public Link Token, Password, Expiry & Revocation Design

- Raw tokens are generated via `crypto.randomBytes(32).toString('base64url')` (256-bit entropy) and never persisted or logged.
- MongoDB stores only `SHA-256(rawToken)` in `tokenHash`.
- Link passwords are hashed with `bcryptjs` (`12` salt rounds); `passwordHash` and `tokenHash` are excluded from schema serialization (`select: false` and `toJSON`).
- Password-protected links never leak file metadata before password verification.
- Revoked (`isActive: false`), expired (`expiresAt <= now`), invalid tokens, and deleted files all return a uniform `404` response so token/file existence cannot be enumerated.

## 5. Testing Instructions

```bash
npm test --prefix backend
npm run lint --prefix frontend
npm run build --prefix frontend
```

Tests run against the isolated `cloudvault_test` database and clean up all test records and uploaded files automatically.

## 6. Future S3 Compatibility

Because `fileAccess.service.js` and `share.service.js` access stored bytes strictly through `getStorageProvider()` (`StorageProvider`), migrating to `S3StorageProvider` requires no permission-model or controller rewrites: `LocalStorageProvider.createReadStream` can be replaced with S3 stream piping or short-lived pre-signed S3 URLs generated only after `resolveUserFileAccess` / `resolveLinkShareAndFile` succeeds.
