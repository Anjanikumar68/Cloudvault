# CloudVault Trash, Restore & Retention Documentation

## 1. Deletion Model

Both `File` (`backend/src/models/File.model.js`) and `Folder` (`backend/src/models/Folder.model.js`) share consistent soft-delete metadata:

- `isDeleted` (`Boolean`, default `false`)
- `deletedAt` (`Date`, default `null`)
- `deletedBy` (`ObjectId` ref `User`, default `null`)
- `deletionBatchId` (`String`, `select: false`, default `null`) — UUID assigned per delete action to record exact deletion provenance
- `storageCleanupPending` (`Boolean`, `select: false`, default `false`, `File` only) — tracks files whose physical storage removal failed and need retry

**Backward Compatibility:** Legacy soft-deleted records lacking `deletedAt`, `deletedBy`, or `deletionBatchId` are handled safely by falling back to `updatedAt` / `createdAt` when listing Trash, allowing single-file restores, and refusing broad child restores when provenance cannot be verified.

## 2. Deletion Batch / Group Strategy

- Soft-deleting a single file assigns a unique `deletionBatchId` to that file.
- Soft-deleting a folder hierarchy (`DELETE /api/folders/:id`) generates one shared `deletionBatchId` and `deletedAt` timestamp for the root folder, all active descendant folders, and all active files inside that hierarchy.
- Physical storage files are **preserved** during soft delete so items remain recoverable from Trash until permanently deleted or expired.

## 3. Restore Policy

### File Restore (`POST /api/trash/files/:id/restore`)
- Verifies ownership (`ownerId: req.user.id`) and `isDeleted: true`.
- Verifies that the physical file still exists in `StorageProvider`; rejects with `409` if missing.
- **Original Folder Policy:** If the file's original folder exists and is active, restores into that folder (`restoredToRoot: false`). If the original folder is deleted or missing, restores the file to **Root** (`folderId: null`, `restoredToRoot: true`) so user data remains recoverable without reviving a deleted folder implicitly.
- Clears `isDeleted`, `deletedAt`, `deletedBy`, `deletionBatchId`, and `storageCleanupPending`.

### Folder Hierarchy Restore (`POST /api/trash/folders/:id/restore`)
- Verifies ownership and `isDeleted: true`.
- If the parent folder is active, restores into the original parent; otherwise restores to **Root** (`parentFolderId: null`, `restoredToRoot: true`).
- Rejects with `409` if an active folder with the same name (case-insensitive) already exists in the destination.
- Restores only descendant folders and files that share the exact `deletionBatchId` of the target folder — **independently deleted children stay in Trash**.
- Skips any file in the batch whose physical storage object is missing (returns `skippedMissingFilesCount` and `skippedMissingFiles`).
- Executes database updates inside a MongoDB transaction when supported by the deployment.

## 4. Permanent Deletion Policy

- `DELETE /api/trash/files/:id/permanent` and `DELETE /api/trash/folders/:id/permanent` require `isDeleted: true` and `ownerId: req.user.id` (active records can never be permanently deleted).
- Physical storage is removed **before** deleting MongoDB metadata. If physical deletion fails, `storageCleanupPending: true` is recorded and DB metadata is preserved so retries remain safe and idempotent.
- `DELETE /api/trash/empty` processes the user's deleted files and folders in bounded batches (`50` records per batch) to avoid unbounded memory usage.

## 5. Retention Policy & Cleanup Command

- Configurable via `TRASH_RETENTION_DAYS=30` in `backend/.env` (default `30` days).
- Cleanup service (`backend/src/services/trashCleanup.service.js`) permanently deletes only records with `isDeleted: true` and `deletedAt <= cutoffDate`, processed in batches of `50`, preserving metadata if storage cleanup fails.
- Cleanup is **never** run automatically on HTTP requests or in development watch loops.

Run manual cleanup from `backend/`:

```bash
npm run cleanup:trash
```

### Scheduling in Production

Run `npm run cleanup:trash --prefix /path/to/CloudVault/backend` on a daily schedule using Linux `cron` (e.g. `0 3 * * *`), a `systemd` timer, or AWS EventBridge scheduled task.

## 6. API Documentation (All Authenticated)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/trash` | Unified paginated list of deleted files and folders (`?search=&page=&limit=&sortOrder=desc\|asc`). |
| `GET` | `/api/trash/files` | Paginated list of deleted files with `originalLocation` and `parentDeleted`. |
| `GET` | `/api/trash/folders` | Paginated list of deleted folders with `originalLocation` and `parentDeleted`. |
| `POST` | `/api/trash/files/:id/restore` | Restores a deleted file after verifying physical storage existence. |
| `POST` | `/api/trash/folders/:id/restore` | Restores a deleted folder hierarchy and batch-deleted files inside it. |
| `DELETE` | `/api/trash/files/:id/permanent` | Permanently deletes a trashed file from storage and MongoDB. |
| `DELETE` | `/api/trash/folders/:id/permanent` | Permanently deletes a trashed folder hierarchy and its trashed files. |
| `DELETE` | `/api/trash/empty` | Permanently empties all trashed items for the authenticated user in batches. |
| `GET` | `/api/dashboard/stats` | Includes `totalFiles`, `totalFolders`, `totalStorageUsed`, `recentFiles`, `trashFilesCount`, and `trashFoldersCount`. |

## 7. Security Decisions & Known Limitations

- Every query is strictly scoped to `ownerId: req.user.id`; cross-user access returns `404`.
- Active records (`isDeleted: false`) are explicitly excluded from permanent delete, empty trash, and retention cleanup queries.
- `storageKey`, `deletionBatchId`, and physical filesystem paths are never exposed in API responses.
- **Known Limitation:** Legacy records soft-deleted without `deletionBatchId` restore only the selected folder itself to avoid accidentally reviving independently deleted children.
