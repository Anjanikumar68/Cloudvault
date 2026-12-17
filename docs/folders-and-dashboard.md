# CloudVault Folder Management & Dashboard Documentation

## Folder API Endpoints (Authenticated)

All endpoints below require a valid HttpOnly JWT cookie (`authenticate` middleware) and derive `ownerId` exclusively from `req.user.id`.

| Method | Endpoint | Query / Body | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/folders` | `{ name, parentFolderId? }` | Creates a root or nested folder after validating parent ownership and duplicate names. |
| `GET` | `/api/folders` | `?parentFolderId=<id\|null\|all>&search=<term>` | Lists active folders belonging to the current user, with optional parent filtering, search, and breadcrumbs. |
| `GET` | `/api/folders/:id` | — | Returns folder details, breadcrumb trail, and direct active subfolders for the owner. |
| `PATCH` | `/api/folders/:id` | `{ name?, parentFolderId? }` | Renames or moves an active folder; blocks duplicate names and circular hierarchies (moving into self or descendants). |
| `DELETE` | `/api/folders/:id` | — | Soft-deletes the folder and its active nested subfolders (`isDeleted: true`). |

## Folder Soft-Delete Behavior

- `DELETE /api/folders/:id` uses **soft delete** (`isDeleted: true`) rather than removing documents from MongoDB.
- **Non-empty folder handling:** If the target folder contains nested subfolders, `softDeleteFolder` performs a breadth-first traversal scoped strictly to `{ ownerId: req.user.id, isDeleted: false }` and marks the target folder together with all active descendant subfolders as `isDeleted: true`. This prevents orphaned active subfolders from remaining invisible under a deleted parent while preserving records for future Trash/Restore features.
- Cross-user safety is enforced on every query using `ownerId: req.user.id`.

## Dashboard Statistics API (Authenticated)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/dashboard/stats` | Returns `{ totalFiles, totalFolders, totalStorageUsed, recentFiles }`. |

Until the File module is implemented, `totalFiles` is `0`, `totalStorageUsed` is `0`, and `recentFiles` is `[]`. `totalFolders` is counted dynamically from MongoDB (`Folder.countDocuments({ ownerId: req.user.id, isDeleted: false })`).
