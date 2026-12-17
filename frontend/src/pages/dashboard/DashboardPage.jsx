import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Clock,
  Files,
  Folder,
  FolderPlus,
  HardDrive,
  Loader2,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../components/common/EmptyState';
import { PageHeader } from '../../components/common/PageHeader';
import { FileList } from '../../components/files/FileList';
import { FilePreviewModal } from '../../components/files/FilePreviewModal';
import { FileUploadModal } from '../../components/files/FileUploadModal';
import { FolderFormModal } from '../../components/folders/FolderModals';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { downloadFile } from '../../services/fileService';
import {
  createFolder,
  getDashboardStats,
  getFolders,
} from '../../services/folderService';
import { formatBytes, formatDate } from '../../utils/formatters';

const DEFAULT_STORAGE_LIMIT_BYTES = 15 * 1024 * 1024 * 1024;

export function DashboardPage() {
  useDocumentTitle('Dashboard');
  const { currentUser } = useAuth();

  const [stats, setStats] = useState({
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
  const [rootFolders, setRootFolders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [previewTarget, setPreviewTarget] = useState(null);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      const [statsRes, foldersRes] = await Promise.all([
        getDashboardStats(),
        getFolders({ parentFolderId: null }),
      ]);

      setStats({
        totalFiles: statsRes?.data?.totalFiles ?? 0,
        totalFolders: statsRes?.data?.totalFolders ?? 0,
        totalStorageUsed: statsRes?.data?.totalStorageUsed ?? 0,
        recentFiles: statsRes?.data?.recentFiles ?? [],
        trashFilesCount: statsRes?.data?.trashFilesCount ?? 0,
        trashFoldersCount: statsRes?.data?.trashFoldersCount ?? 0,
        sharedWithMeCount: statsRes?.data?.sharedWithMeCount ?? 0,
        sharedByMeCount: statsRes?.data?.sharedByMeCount ?? 0,
        recentShares: statsRes?.data?.recentShares ?? [],
      });
      setRootFolders((foldersRes?.data?.folders ?? []).slice(0, 4));
    } catch (err) {
      setError(err.message || 'Unable to load dashboard data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleQuickCreateFolder = async (name) => {
    await createFolder({ name, parentFolderId: null });
    await loadDashboard();
  };

  const handleDownloadRecent = async (file) => {
    try {
      await downloadFile(file.id, file.originalName);
    } catch (err) {
      setError(err.message || 'Unable to download file.');
    }
  };

  const firstName = currentUser?.name?.split(' ')[0] || 'there';
  const storageLimitBytes = currentUser?.storageLimitBytes ?? DEFAULT_STORAGE_LIMIT_BYTES;
  const usagePercent = Math.min(
    100,
    Math.round((stats.totalStorageUsed / storageLimitBytes) * 100)
  );

  const statCards = [
    {
      label: 'Total Files',
      value: String(stats.totalFiles),
      helper:
        stats.totalFiles === 0
          ? 'No files uploaded yet'
          : `${stats.totalFiles} active ${stats.totalFiles === 1 ? 'file' : 'files'}`,
      icon: Files,
    },
    {
      label: 'Total Folders',
      value: String(stats.totalFolders),
      helper:
        stats.totalFolders === 1 ? '1 active folder' : `${stats.totalFolders} active folders`,
      icon: Folder,
    },
    {
      label: 'Storage Used',
      value: formatBytes(stats.totalStorageUsed),
      helper: `of ${formatBytes(storageLimitBytes)}`,
      icon: HardDrive,
    },
    {
      label: 'Recent Activity',
      value: String(stats.recentFiles.length),
      helper:
        stats.recentFiles.length === 0 ? 'No recent uploads' : 'Latest uploaded files',
      icon: Activity,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description="Monitor your workspace storage, folders, and recent CloudVault activity."
        actions={
          <>
            <Button variant="secondary" onClick={() => setIsCreateOpen(true)}>
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              <span>Quick Create Folder</span>
            </Button>
            <Button onClick={() => setIsUploadOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Upload Files</span>
            </Button>
          </>
        }
      />

      {error && (
        <Card className="flex flex-col gap-3 border-red-200 bg-red-50 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 text-sm text-red-700" role="alert">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={loadDashboard}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </Card>
      )}

      {isLoading ? (
        <Card className="flex items-center justify-center py-12 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
          <span>Loading dashboard statistics...</span>
        </Card>
      ) : (
        <>
          <section aria-label="Workspace statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {statCards.map(({ label, value, helper, icon: Icon }) => (
              <Card key={label}>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-500">{label}</p>
                    <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
                    <p className="mt-1 text-xs text-slate-500">{helper}</p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
              </Card>
            ))}
          </section>

          <Card>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <HardDrive className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Storage Usage</h2>
                  <p className="text-xs text-slate-500">
                    {formatBytes(stats.totalStorageUsed)} used of {formatBytes(storageLimitBytes)}
                  </p>
                </div>
              </div>
              <span className="text-sm font-semibold text-slate-700">{usagePercent}% used</span>
            </div>

            <div
              className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuenow={usagePercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Workspace storage usage"
            >
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${usagePercent}%` }}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <Share2 className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                  <Link to="/shared-with-me" className="hover:text-blue-700">
                    Shared with me: <strong>{stats.sharedWithMeCount}</strong>
                  </Link>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Send className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                  <Link to="/shared-by-me" className="hover:text-blue-700">
                    Shared by me: <strong>{stats.sharedByMeCount}</strong>
                  </Link>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <Trash2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>
                    Trash: {stats.trashFilesCount} {stats.trashFilesCount === 1 ? 'file' : 'files'},{' '}
                    {stats.trashFoldersCount} {stats.trashFoldersCount === 1 ? 'folder' : 'folders'}
                  </span>
                </span>
                <Link to="/trash" className="font-medium text-blue-600 hover:text-blue-700">
                  Open Trash
                </Link>
              </div>
            </div>
          </Card>

          {stats.recentShares.length > 0 && (
            <section aria-labelledby="recent-shares-heading" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 id="recent-shares-heading" className="text-base font-semibold text-slate-900">
                  Recent Sharing Activity
                </h2>
                <Link to="/shared-with-me" className="text-sm font-medium text-blue-600 hover:text-blue-700">
                  View shared files
                </Link>
              </div>
              <Card padding="p-0" className="overflow-hidden">
                <ul className="divide-y divide-slate-200 text-sm">
                  {stats.recentShares.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">{item.fileName}</p>
                        <p className="text-xs text-slate-500">
                          {item.direction === 'sent'
                            ? `Shared with ${item.counterparty}`
                            : `Shared by ${item.counterparty}`}{' '}
                          · {item.permission}
                        </p>
                      </div>
                      <span className="text-xs text-slate-500">{formatDate(item.sharedAt)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          )}

          <section aria-labelledby="dashboard-folders-heading" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 id="dashboard-folders-heading" className="text-base font-semibold text-slate-900">
                Your Folders
              </h2>
              <Link to="/folders" className="text-sm font-medium text-blue-600 hover:text-blue-700">
                Manage folders
              </Link>
            </div>

            {rootFolders.length === 0 ? (
              <EmptyState
                icon={Folder}
                title="No folders yet"
                description="Create your first folder to start organizing your CloudVault workspace."
                action={
                  <Button size="sm" onClick={() => setIsCreateOpen(true)}>
                    <FolderPlus className="h-4 w-4" aria-hidden="true" />
                    <span>Create Folder</span>
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {rootFolders.map((folder) => (
                  <Link
                    key={folder.id}
                    to={`/folders?folder=${folder.id}`}
                    className="block rounded-xl focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <Card className="h-full transition-colors hover:border-blue-300">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                          <Folder className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {folder.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            Created {formatDate(folder.createdAt)}
                          </p>
                        </div>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="recent-files-heading" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 id="recent-files-heading" className="text-base font-semibold text-slate-900">
                Recent Files
              </h2>
              <Link to="/files" className="text-sm font-medium text-blue-600 hover:text-blue-700">
                Open My Files
              </Link>
            </div>

            {stats.recentFiles.length === 0 ? (
              <EmptyState
                icon={Clock}
                title="No recent files"
                description="Upload your first file to see recent uploads here."
                action={
                  <Button size="sm" onClick={() => setIsUploadOpen(true)}>
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>Upload Files</span>
                  </Button>
                }
              />
            ) : (
              <FileList
                files={stats.recentFiles}
                headingId="dashboard-recent-files-caption"
                caption="Recent files in CloudVault"
                compact
                onPreview={setPreviewTarget}
                onDownload={handleDownloadRecent}
              />
            )}
          </section>
        </>
      )}

      <FolderFormModal
        isOpen={isCreateOpen}
        mode="create"
        onClose={() => setIsCreateOpen(false)}
        onSubmit={handleQuickCreateFolder}
      />

      <FileUploadModal
        isOpen={isUploadOpen}
        folderId={null}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={loadDashboard}
      />

      <FilePreviewModal
        isOpen={Boolean(previewTarget)}
        file={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />
    </div>
  );
}
