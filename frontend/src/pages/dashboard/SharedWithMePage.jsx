import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Loader2,
  RefreshCw,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FileRenameModal } from '../../components/files/FileActions';
import { FilePreviewModal } from '../../components/files/FilePreviewModal';
import { FileTypeIcon } from '../../components/files/FileTypeIcon';
import { SharedFileActions } from '../../components/shares/SharedFileActions';
import { SharedFileCard } from '../../components/shares/SharedFileCard';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { downloadFile, renameFile } from '../../services/fileService';
import { getSharedWithMe } from '../../services/shareService';
import { formatBytes, formatDate } from '../../utils/formatters';

const PAGE_LIMIT = 12;

export function SharedWithMePage() {
  useDocumentTitle('Shared With Me');

  const [shares, setShares] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1, hasMore: false });
  const [page, setPage] = useState(1);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortOption, setSortOption] = useState('sharedAt:desc');
  const [viewMode, setViewMode] = useState('list');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const [previewTarget, setPreviewTarget] = useState(null);
  const [renameTarget, setRenameTarget] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const [sortBy, sortOrder] = sortOption.split(':');

  const loadReceived = useCallback(async () => {
    setIsLoading(true);
    setError('');
    setActionError('');

    try {
      const response = await getSharedWithMe({
        search: debouncedSearch,
        page,
        limit: PAGE_LIMIT,
        sortBy,
        sortOrder,
      });

      setShares(response?.data?.shares ?? []);
      setPagination(
        response?.data?.pagination ?? { page: 1, total: 0, totalPages: 1, hasMore: false }
      );
    } catch (err) {
      setError(err.message || 'Unable to load shared files.');
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, page, sortBy, sortOrder]);

  useEffect(() => {
    loadReceived();
  }, [loadReceived]);

  const handleDownload = async (file) => {
    setActionError('');
    try {
      await downloadFile(file.id, file.originalName);
    } catch (err) {
      setActionError(err.message || 'Unable to download shared file.');
    }
  };

  const handleRename = async (fileId, originalName) => {
    await renameFile(fileId, originalName);
    await loadReceived();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shared With Me"
        description="Files shared with you by other CloudVault users."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <search className="w-full sm:max-w-xs">
          <form onSubmit={(event) => event.preventDefault()} className="relative flex items-center">
            <label htmlFor="shared-with-me-search" className="sr-only">
              Search shared files
            </label>
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="shared-with-me-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search file or owner..."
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

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="shared-with-me-sort" className="sr-only">
            Sort shared files
          </label>
          <select
            id="shared-with-me-sort"
            value={sortOption}
            onChange={(event) => {
              setSortOption(event.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <option value="sharedAt:desc">Recently shared</option>
            <option value="sharedAt:asc">Oldest shared</option>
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
            <Button variant="secondary" size="sm" onClick={loadReceived}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Retry</span>
            </Button>
          )}
        </Card>
      )}

      {isLoading ? (
        <Card className="flex items-center justify-center py-14 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
          <span>Loading shared files...</span>
        </Card>
      ) : shares.length === 0 ? (
        <EmptyState
          icon={Share2}
          title={debouncedSearch ? 'No matching shared files' : 'Nothing shared with you yet'}
          description={
            debouncedSearch
              ? `No shared files matched "${debouncedSearch}".`
              : 'When other CloudVault users share files with you, they will appear here.'
          }
          action={
            debouncedSearch ? (
              <Button variant="secondary" size="sm" onClick={() => setSearchQuery('')}>
                Clear Search
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          {viewMode === 'grid' ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shares.map((share) => (
                <SharedFileCard
                  key={share.id}
                  mode="received"
                  share={share}
                  onPreview={setPreviewTarget}
                  onDownload={handleDownload}
                  onRename={setRenameTarget}
                />
              ))}
            </div>
          ) : (
            <div
              role="region"
              tabIndex={0}
              aria-labelledby="shared-with-me-table-caption"
              className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <table className="min-w-full border-collapse text-left text-sm">
                <caption id="shared-with-me-table-caption" className="sr-only">
                  Files shared with you
                </caption>
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      File
                    </th>
                    <th scope="col" className="hidden px-4 py-3 sm:table-cell">
                      Owner
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Permission
                    </th>
                    <th scope="col" className="hidden px-4 py-3 md:table-cell">
                      Shared Date
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {shares.map((share) => (
                    <tr key={share.id} className="hover:bg-slate-50/80">
                      <th scope="row" className="px-4 py-3.5 font-medium text-slate-900">
                        <div className="flex items-center gap-3">
                          <FileTypeIcon
                            extension={share.file.extension}
                            mimeType={share.file.mimeType}
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">
                              {share.file.originalName}
                            </p>
                            <p className="text-xs font-normal text-slate-500">
                              {share.file.extension?.toUpperCase()} · {formatBytes(share.file.size)}
                            </p>
                          </div>
                        </div>
                      </th>
                      <td className="hidden px-4 py-3.5 sm:table-cell">
                        <p className="font-medium text-slate-800">{share.owner?.name}</p>
                        <p className="text-xs text-slate-500">{share.owner?.email}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <StatusBadge tone={share.permission === 'editor' ? 'blue' : 'slate'}>
                          {share.permission}
                        </StatusBadge>
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3.5 text-slate-500 md:table-cell">
                        {formatDate(share.sharedAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <SharedFileActions
                          mode="received"
                          share={share}
                          onPreview={setPreviewTarget}
                          onDownload={handleDownload}
                          onRename={setRenameTarget}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-sm text-slate-600">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} shared files)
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
    </div>
  );
}
