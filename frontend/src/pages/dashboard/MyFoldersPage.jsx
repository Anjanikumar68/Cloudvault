import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Folder,
  FolderPlus,
  Home,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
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
import { DeleteFolderModal, FolderFormModal } from '../../components/folders/FolderModals';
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
import {
  createFolder,
  deleteFolder,
  getFolders,
  renameFolder,
} from '../../services/folderService';
import { formatDate } from '../../utils/formatters';

const FILES_PAGE_LIMIT = 12;

export function MyFoldersPage() {
  useDocumentTitle('My Folders');
  const [searchParams, setSearchParams] = useSearchParams();
  const currentFolderId = searchParams.get('folder') || null;

  const [folders, setFolders] = useState([]);
  const [parentFolder, setParentFolder] = useState(null);
  const [breadcrumbs, setBreadcrumbs] = useState([]);

  const [files, setFiles] = useState([]);
  const [filePagination, setFilePagination] = useState({ page: 1, total: 0, hasMore: false });
  const [isLoadingMoreFiles, setIsLoadingMoreFiles] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortOption, setSortOption] = useState('createdAt:desc');
  const [viewMode, setViewMode] = useState('grid');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [renameFolderTarget, setRenameFolderTarget] = useState(null);
  const [deleteFolderTarget, setDeleteFolderTarget] = useState(null);

  const [previewFileTarget, setPreviewFileTarget] = useState(null);
  const [shareFileTarget, setShareFileTarget] = useState(null);
  const [renameFileTarget, setRenameFileTarget] = useState(null);
  const [moveFileTarget, setMoveFileTarget] = useState(null);
  const [deleteFileTarget, setDeleteFileTarget] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const [sortBy, sortOrder] = sortOption.split(':');

  const loadWorkspace = useCallback(async () => {
    setIsLoading(true);
    setError('');
    setActionError('');

    try {
      const [foldersRes, filesRes] = await Promise.all([
        getFolders({
          parentFolderId: currentFolderId,
          search: debouncedSearch || undefined,
        }),
        getFiles({
          folderId: currentFolderId,
          search: debouncedSearch || undefined,
          page: 1,
          limit: FILES_PAGE_LIMIT,
          sortBy,
          sortOrder,
        }),
      ]);

      setFolders(foldersRes?.data?.folders ?? []);
      setParentFolder(foldersRes?.data?.parentFolder ?? null);
      setBreadcrumbs(foldersRes?.data?.breadcrumbs ?? []);

      setFiles(filesRes?.data?.files ?? []);
      setFilePagination(
        filesRes?.data?.pagination ?? { page: 1, total: 0, hasMore: false }
      );
    } catch (err) {
      setError(err.message || 'Unable to load workspace contents.');
    } finally {
      setIsLoading(false);
    }
  }, [currentFolderId, debouncedSearch, sortBy, sortOrder]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleLoadMoreFiles = async () => {
    if (!filePagination.hasMore || isLoadingMoreFiles) return;
    setIsLoadingMoreFiles(true);
    try {
      const nextPage = filePagination.page + 1;
      const filesRes = await getFiles({
        folderId: currentFolderId,
        search: debouncedSearch || undefined,
        page: nextPage,
        limit: FILES_PAGE_LIMIT,
        sortBy,
        sortOrder,
      });
      setFiles((prev) => [...prev, ...(filesRes?.data?.files ?? [])]);
      setFilePagination(filesRes?.data?.pagination ?? { page: nextPage, total: 0, hasMore: false });
    } catch (err) {
      setActionError(err.message || 'Unable to load more files.');
    } finally {
      setIsLoadingMoreFiles(false);
    }
  };

  const openFolder = (folderId) => {
    setSearchQuery('');
    setDebouncedSearch('');
    if (folderId) {
      setSearchParams({ folder: folderId });
    } else {
      setSearchParams({});
    }
  };

  const handleGoUp = () => {
    if (!parentFolder?.parentFolderId) {
      openFolder(null);
    } else {
      openFolder(parentFolder.parentFolderId);
    }
  };

  const handleCreateFolder = async (name) => {
    await createFolder({ name, parentFolderId: currentFolderId });
    await loadWorkspace();
  };

  const handleRenameFolder = async (name) => {
    if (!renameFolderTarget) return;
    await renameFolder(renameFolderTarget.id, { name });
    await loadWorkspace();
  };

  const handleDeleteFolder = async (folderId) => {
    await deleteFolder(folderId);
    window.dispatchEvent(new Event('cloudvault:data-changed'));
    await loadWorkspace();
  };

  const handleDownloadFile = async (file) => {
    setActionError('');
    try {
      await downloadFile(file.id, file.originalName);
    } catch (err) {
      setActionError(err.message || 'Unable to download file.');
    }
  };

  const handleRenameFile = async (fileId, originalName) => {
    await renameFile(fileId, originalName);
    await loadWorkspace();
  };

  const handleMoveFile = async (fileId, destinationFolderId) => {
    await moveFile(fileId, destinationFolderId);
    await loadWorkspace();
  };

  const handleDeleteFile = async (fileId) => {
    await deleteFile(fileId);
    await loadWorkspace();
  };

  const hasAnyItems = folders.length > 0 || files.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={parentFolder ? parentFolder.name : 'My Folders'}
        description="Organize folders and upload, preview, download, rename, or move files."
        actions={
          <>
            <Button variant="secondary" onClick={() => setIsCreateFolderOpen(true)}>
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              <span>Create Folder</span>
            </Button>
            <Button onClick={() => setIsUploadOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Upload Files</span>
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Folder breadcrumbs" className="flex flex-wrap items-center gap-1.5 text-sm">
          {currentFolderId && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleGoUp}
              aria-label="Go to parent folder"
              className="mr-1 px-2"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back</span>
            </Button>
          )}

          <button
            type="button"
            onClick={() => openFolder(null)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium focus-visible:outline-2 focus-visible:outline-blue-600 ${
              !currentFolderId
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Root</span>
          </button>

          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <span key={crumb.id} className="inline-flex items-center gap-1.5">
                <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => openFolder(crumb.id)}
                  aria-current={isLast ? 'location' : undefined}
                  className={`rounded-md px-2 py-1 font-medium focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    isLast
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {crumb.name}
                </button>
              </span>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center gap-2.5">
          <search className="w-full sm:w-56">
            <form onSubmit={(event) => event.preventDefault()} className="relative flex items-center">
              <label htmlFor="folder-workspace-search" className="sr-only">
                Search folders and files
              </label>
              <Search
                className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="folder-workspace-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search folders & files..."
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-blue-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 rounded p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </form>
          </search>

          <label htmlFor="folder-files-sort" className="sr-only">
            Sort files
          </label>
          <select
            id="folder-files-sort"
            value={sortOption}
            onChange={(event) => setSortOption(event.target.value)}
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
            <Button variant="secondary" size="sm" onClick={loadWorkspace}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Retry</span>
            </Button>
          )}
        </Card>
      )}

      {isLoading ? (
        <Card className="flex items-center justify-center py-14 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
          <span>Loading workspace...</span>
        </Card>
      ) : !hasAnyItems ? (
        <EmptyState
          icon={Folder}
          title={debouncedSearch ? 'No matching folders or files' : 'This location is empty'}
          description={
            debouncedSearch
              ? `No folders or files matched "${debouncedSearch}".`
              : currentFolderId
                ? 'Create a subfolder or upload files into this folder.'
                : 'Start by creating a folder or uploading files to your CloudVault workspace.'
          }
          action={
            debouncedSearch ? (
              <Button variant="secondary" size="sm" onClick={() => setSearchQuery('')}>
                Clear Search
              </Button>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Button variant="secondary" size="sm" onClick={() => setIsCreateFolderOpen(true)}>
                  <FolderPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Create Folder</span>
                </Button>
                <Button size="sm" onClick={() => setIsUploadOpen(true)}>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Upload Files</span>
                </Button>
              </div>
            )
          }
        />
      ) : (
        <div className="space-y-8">
          {folders.length > 0 && (
            <section aria-labelledby="subfolders-heading" className="space-y-3">
              <h2 id="subfolders-heading" className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Folders ({folders.length})
              </h2>

              {viewMode === 'grid' ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {folders.map((folder) => (
                    <Card
                      key={folder.id}
                      className="flex flex-col justify-between gap-4 hover:border-blue-300"
                    >
                      <button
                        type="button"
                        onClick={() => openFolder(folder.id)}
                        className="group flex w-full flex-col items-start text-left focus-visible:outline-2 focus-visible:outline-blue-600"
                      >
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 group-hover:bg-blue-100">
                          <Folder className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <h3 className="mt-4 w-full truncate text-base font-semibold text-slate-900 group-hover:text-blue-700">
                          {folder.name}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          Updated {formatDate(folder.updatedAt)}
                        </p>
                      </button>

                      <div className="flex items-center justify-end gap-1 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => setRenameFolderTarget(folder)}
                          aria-label={`Rename ${folder.name}`}
                          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Rename</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteFolderTarget(folder)}
                          aria-label={`Delete ${folder.name}`}
                          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-blue-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                <div
                  role="region"
                  tabIndex={0}
                  aria-labelledby="folders-table-caption"
                  className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <table className="min-w-full border-collapse text-left text-sm">
                    <caption id="folders-table-caption" className="sr-only">
                      CloudVault folders list
                    </caption>
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th scope="col" className="px-4 py-3">
                          Folder Name
                        </th>
                        <th scope="col" className="hidden px-4 py-3 sm:table-cell">
                          Created
                        </th>
                        <th scope="col" className="hidden px-4 py-3 md:table-cell">
                          Last Updated
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {folders.map((folder) => (
                        <tr key={folder.id} className="hover:bg-slate-50/80">
                          <th scope="row" className="px-4 py-3.5 font-medium text-slate-900">
                            <button
                              type="button"
                              onClick={() => openFolder(folder.id)}
                              className="inline-flex items-center gap-3 text-left hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                            >
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                <Folder className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <span className="truncate font-medium">{folder.name}</span>
                            </button>
                          </th>
                          <td className="hidden whitespace-nowrap px-4 py-3.5 text-slate-500 sm:table-cell">
                            {formatDate(folder.createdAt)}
                          </td>
                          <td className="hidden whitespace-nowrap px-4 py-3.5 text-slate-500 md:table-cell">
                            {formatDate(folder.updatedAt)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setRenameFolderTarget(folder)}
                                aria-label={`Rename ${folder.name}`}
                                className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Rename</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteFolderTarget(folder)}
                                aria-label={`Delete ${folder.name}`}
                                className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-blue-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {files.length > 0 && (
            <section aria-labelledby="folder-files-heading" className="space-y-3">
              <h2 id="folder-files-heading" className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Files ({filePagination.total})
              </h2>

              {viewMode === 'grid' ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {files.map((file) => (
                    <FileCard
                      key={file.id}
                      file={file}
                      onPreview={setPreviewFileTarget}
                      onDownload={handleDownloadFile}
                      onShare={setShareFileTarget}
                      onRename={setRenameFileTarget}
                      onMove={setMoveFileTarget}
                      onDelete={setDeleteFileTarget}
                    />
                  ))}
                </div>
              ) : (
                <FileList
                  files={files}
                  headingId="folder-files-table-caption"
                  caption="Files in current folder"
                  onPreview={setPreviewFileTarget}
                  onDownload={handleDownloadFile}
                  onShare={setShareFileTarget}
                  onRename={setRenameFileTarget}
                  onMove={setMoveFileTarget}
                  onDelete={setDeleteFileTarget}
                />
              )}

              {filePagination.hasMore && (
                <div className="flex justify-center pt-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleLoadMoreFiles}
                    disabled={isLoadingMoreFiles}
                  >
                    {isLoadingMoreFiles ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Loading more...</span>
                      </>
                    ) : (
                      <span>Load More Files</span>
                    )}
                  </Button>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      <FolderFormModal
        isOpen={isCreateFolderOpen}
        mode="create"
        parentFolderName={parentFolder?.name || null}
        onClose={() => setIsCreateFolderOpen(false)}
        onSubmit={handleCreateFolder}
      />

      <FolderFormModal
        isOpen={Boolean(renameFolderTarget)}
        mode="rename"
        initialName={renameFolderTarget?.name || ''}
        onClose={() => setRenameFolderTarget(null)}
        onSubmit={handleRenameFolder}
      />

      <DeleteFolderModal
        isOpen={Boolean(deleteFolderTarget)}
        folder={deleteFolderTarget}
        onClose={() => setDeleteFolderTarget(null)}
        onConfirm={handleDeleteFolder}
      />

      <FileUploadModal
        isOpen={isUploadOpen}
        folderId={currentFolderId}
        folderName={parentFolder?.name || null}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={loadWorkspace}
      />

      <FilePreviewModal
        isOpen={Boolean(previewFileTarget)}
        file={previewFileTarget}
        onClose={() => setPreviewFileTarget(null)}
      />

      <FileRenameModal
        isOpen={Boolean(renameFileTarget)}
        file={renameFileTarget}
        onClose={() => setRenameFileTarget(null)}
        onSubmit={handleRenameFile}
      />

      <FileMoveModal
        isOpen={Boolean(moveFileTarget)}
        file={moveFileTarget}
        onClose={() => setMoveFileTarget(null)}
        onSubmit={handleMoveFile}
      />

      <FileDeleteModal
        isOpen={Boolean(deleteFileTarget)}
        file={deleteFileTarget}
        onClose={() => setDeleteFileTarget(null)}
        onConfirm={handleDeleteFile}
      />

      <ShareFileModal
        isOpen={Boolean(shareFileTarget)}
        file={shareFileTarget}
        onClose={() => setShareFileTarget(null)}
      />
    </div>
  );
}
