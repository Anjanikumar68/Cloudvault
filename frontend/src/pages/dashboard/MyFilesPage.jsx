import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Files,
  LayoutGrid,
  List,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '../../components/common/EmptyState';
import { PageHeader } from '../../components/common/PageHeader';
import {
  FileDeleteModal,
  FileMoveModal,
  FileRenameModal,
} from '../../components/files/FileActions';
import { FileCard } from '../../components/files/FileCard';
import { FileList } from '../../components/files/FileList';
import { FilePreviewModal } from '../../components/files/FilePreviewModal';
import { FileUploadModal } from '../../components/files/FileUploadModal';
import { ShareFileModal } from '../../components/shares/ShareFileModal';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  deleteFile,
  downloadFile,
  getFiles,
  moveFile,
  renameFile,
} from '../../services/fileService';

const PAGE_LIMIT = 12;

export function MyFilesPage() {
  useDocumentTitle('My Files');
  const [searchParams, setSearchParams] = useSearchParams();

  const initialSearch = searchParams.get('search') || '';
  const shouldOpenUpload = searchParams.get('upload') === '1';

  const [files, setFiles] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1, hasMore: false });
  const [page, setPage] = useState(1);

  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [sortOption, setSortOption] = useState('createdAt:desc');
  const [viewMode, setViewMode] = useState('list');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const [isUploadOpen, setIsUploadOpen] = useState(shouldOpenUpload);
  const [previewTarget, setPreviewTarget] = useState(null);
  const [shareTarget, setShareTarget] = useState(null);
  const [renameTarget, setRenameTarget] = useState(null);
  const [moveTarget, setMoveTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    const queryFromUrl = searchParams.get('search') || '';
    if (queryFromUrl && queryFromUrl !== searchQuery) {
      setSearchQuery(queryFromUrl);
      setDebouncedSearch(queryFromUrl);
    }
    if (searchParams.get('upload') === '1') {
      setIsUploadOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('upload');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, searchQuery, setSearchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const [sortBy, sortOrder] = sortOption.split(':');

  const loadFiles = useCallback(async () => {
    setIsLoading(true);
    setError('');
    setActionError('');

    try {
      const response = await getFiles({
        folderId: 'all',
        search: debouncedSearch || undefined,
        page,
        limit: PAGE_LIMIT,
        sortBy,
        sortOrder,
      });

      setFiles(response?.data?.files ?? []);
      setPagination(
        response?.data?.pagination ?? { page: 1, total: 0, totalPages: 1, hasMore: false }
      );
    } catch (err) {
      setError(err.message || 'Unable to load files.');
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, page, sortBy, sortOrder]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  const handleDownload = async (file) => {
    setActionError('');
    try {
      await downloadFile(file.id, file.originalName);
    } catch (err) {
      setActionError(err.message || 'Unable to download file.');
    }
  };

  const handleRename = async (fileId, originalName) => {
    await renameFile(fileId, originalName);
    await loadFiles();
  };

  const handleMove = async (fileId, destinationFolderId) => {
    await moveFile(fileId, destinationFolderId);
    await loadFiles();
  };

  const handleDelete = async (fileId) => {
    await deleteFile(fileId);
    await loadFiles();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Files"
        description="Browse, search, preview, download, and manage all your CloudVault files."
        actions={
          <Button onClick={() => setIsUploadOpen(true)}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Upload Files</span>
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <search className="w-full sm:max-w-xs">
          <form onSubmit={(event) => event.preventDefault()} className="relative flex items-center">
            <label htmlFor="my-files-search" className="sr-only">
              Search files
            </label>
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="my-files-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search files by name..."
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-blue-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear file search"
                className="absolute right-2 rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </form>
        </search>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="my-files-sort" className="sr-only">
            Sort files
          </label>
          <select
            id="my-files-sort"
            value={sortOption}
            onChange={(event) => {
              setSortOption(event.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <option value="createdAt:desc">Newest first</option>
            <option value="createdAt:asc">Oldest first</option>
            <option value="name:asc">Name (A–Z)</option>
            <option value="size:desc">Largest first</option>
          </select>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              aria-label="List view"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-blue-600 ${
                viewMode === 'list'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-4 w-4" aria-hidden="true" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              aria-label="Grid view"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-blue-600 ${
                viewMode === 'grid'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-4 w-4" aria-hidden="true" />
              <span>Grid</span>
            </button>
          </div>
        </div>
      </div>

      {(error || actionError) && (
        <Card className="flex flex-col gap-3 border-red-200 bg-red-50 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 text-sm text-red-700" role="alert">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{error || actionError}</span>
          </div>
          {error && (
            <Button variant="secondary" size="sm" onClick={loadFiles}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Retry</span>
            </Button>
          )}
        </Card>
      )}

      {isLoading ? (
        <Card className="flex items-center justify-center py-14 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
          <span>Loading files...</span>
        </Card>
      ) : files.length === 0 ? (
        <EmptyState
          icon={Files}
          title={debouncedSearch ? 'No matching files' : 'No files uploaded yet'}
          description={
            debouncedSearch
              ? `No files matched "${debouncedSearch}".`
              : 'Upload documents, spreadsheets, presentations, or images to CloudVault.'
          }
          action={
            debouncedSearch ? (
              <Button variant="secondary" size="sm" onClick={() => setSearchQuery('')}>
                Clear Search
              </Button>
            ) : (
              <Button size="sm" onClick={() => setIsUploadOpen(true)}>
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Upload Files</span>
              </Button>
            )
          }
        />
      ) : (
        <>
          {viewMode === 'list' ? (
            <FileList
              files={files}
              headingId="my-files-table-caption"
              caption="My CloudVault files"
              onPreview={setPreviewTarget}
              onDownload={handleDownload}
              onShare={setShareTarget}
              onRename={setRenameTarget}
              onMove={setMoveTarget}
              onDelete={setDeleteTarget}
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {files.map((file) => (
                <FileCard
                  key={file.id}
                  file={file}
                  onPreview={setPreviewTarget}
                  onDownload={handleDownload}
                  onShare={setShareTarget}
                  onRename={setRenameTarget}
                  onMove={setMoveTarget}
                  onDelete={setDeleteTarget}
                />
              ))}
            </div>
          )}

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-sm text-slate-600">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} files)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  disabled={pagination.page <= 1}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Previous</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPage((prev) => prev + 1)}
                  disabled={!pagination.hasMore}
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <FileUploadModal
        isOpen={isUploadOpen}
        folderId={null}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={loadFiles}
      />

      <FilePreviewModal
        isOpen={Boolean(previewTarget)}
        file={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />

      <FileRenameModal
        isOpen={Boolean(renameTarget)}
        file={renameTarget}
        onClose={() => setRenameTarget(null)}
        onSubmit={handleRename}
      />

      <FileMoveModal
        isOpen={Boolean(moveTarget)}
        file={moveTarget}
        onClose={() => setMoveTarget(null)}
        onSubmit={handleMove}
      />

      <FileDeleteModal
        isOpen={Boolean(deleteTarget)}
        file={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />

      <ShareFileModal
        isOpen={Boolean(shareTarget)}
        file={shareTarget}
        onClose={() => setShareTarget(null)}
      />
    </div>
  );
}
