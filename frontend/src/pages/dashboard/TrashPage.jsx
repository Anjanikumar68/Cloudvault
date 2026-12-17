import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Folder,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FileTypeIcon } from '../../components/files/FileTypeIcon';
import {
  EmptyTrashModal,
  PermanentDeleteModal,
} from '../../components/trash/TrashModals';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  emptyTrash,
  getTrashItems,
  permanentDeleteTrashFile,
  permanentDeleteTrashFolder,
  restoreTrashFile,
  restoreTrashFolder,
} from '../../services/trashService';
import { formatBytes, formatDate } from '../../utils/formatters';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'files', label: 'Files' },
  { id: 'folders', label: 'Folders' },
];

const PAGE_LIMIT = 15;

export function TrashPage() {
  useDocumentTitle('Trash');

  const [activeTab, setActiveTab] = useState('all');
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1, hasMore: false });
  const [page, setPage] = useState(1);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [restoringId, setRestoringId] = useState('');

  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState(null);
  const [isEmptyTrashOpen, setIsEmptyTrashOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadTrash = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      const response = await getTrashItems({
        type: activeTab,
        page,
        limit: PAGE_LIMIT,
        search: debouncedSearch,
        sortOrder,
      });

      setItems(response?.data?.items ?? []);
      setPagination(
        response?.data?.pagination ?? { page: 1, total: 0, totalPages: 1, hasMore: false }
      );
    } catch (err) {
      setError(err.message || 'Unable to load Trash items.');
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, page, debouncedSearch, sortOrder]);

  useEffect(() => {
    loadTrash();
  }, [loadTrash]);

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setPage(1);
    setFeedback(null);
  };

  const handleRestore = async (item) => {
    setRestoringId(item.id);
    setFeedback(null);

    try {
      const response =
        item.itemType === 'folder'
          ? await restoreTrashFolder(item.id)
          : await restoreTrashFile(item.id);

      setFeedback({
        type: 'success',
        message: response?.message || `"${item.name}" restored successfully.`,
      });
      await loadTrash();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || `Unable to restore "${item.name}".`,
      });
    } finally {
      setRestoringId('');
    }
  };

  const handlePermanentDelete = async (item) => {
    const response =
      item.itemType === 'folder'
        ? await permanentDeleteTrashFolder(item.id)
        : await permanentDeleteTrashFile(item.id);

    setFeedback({
      type: 'success',
      message: response?.message || `"${item.name}" permanently deleted.`,
    });
    await loadTrash();
  };

  const handleEmptyTrash = async () => {
    const response = await emptyTrash();
    setFeedback({
      type: 'success',
      message: response?.message || 'Trash emptied successfully.',
    });
    setPage(1);
    await loadTrash();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trash"
        description="Restore deleted files and folder hierarchies or permanently remove them."
        actions={
          <Button
            variant="danger"
            onClick={() => setIsEmptyTrashOpen(true)}
            disabled={isLoading || pagination.total === 0}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Empty Trash</span>
          </Button>
        }
      />

      <Card padding="p-4" className="flex items-start gap-3 bg-slate-50">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
        <p className="text-sm text-slate-600">
          Deleted items remain in Trash until restored or permanently deleted. Expired items are
          removed according to the configured 30-day retention policy.
        </p>
      </Card>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Filter Trash items"
          className="inline-flex rounded-lg border border-slate-200 bg-white p-1"
        >
          {TABS.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleTabChange(tab.id)}
                className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  isSelected
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <search className="w-full sm:w-64">
            <form onSubmit={(event) => event.preventDefault()} className="relative flex items-center">
              <label htmlFor="trash-search-input" className="sr-only">
                Search deleted items
              </label>
              <Search
                className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="trash-search-input"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search Trash by name..."
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-blue-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear Trash search"
                  className="absolute right-2 rounded p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </form>
          </search>

          <label htmlFor="trash-sort-order" className="sr-only">
            Sort Trash items
          </label>
          <select
            id="trash-sort-order"
            value={sortOrder}
            onChange={(event) => {
              setSortOrder(event.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <option value="desc">Recently deleted</option>
            <option value="asc">Oldest deleted</option>
          </select>
        </div>
      </div>

      {feedback && (
        <Card
          className={`flex items-center justify-between gap-3 ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2.5 text-sm" role="status">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="rounded p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </Card>
      )}

      {error && (
        <Card className="flex flex-col gap-3 border-red-200 bg-red-50 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 text-sm text-red-700" role="alert">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={loadTrash}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </Card>
      )}

      {isLoading ? (
        <Card className="flex items-center justify-center py-14 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
          <span>Loading Trash...</span>
        </Card>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Trash2}
          title={debouncedSearch ? 'No matching Trash items' : 'Trash is empty'}
          description={
            debouncedSearch
              ? `No deleted items matched "${debouncedSearch}".`
              : 'Deleted files and folders will appear here when you move them to Trash.'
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
          <div
            role="region"
            tabIndex={0}
            aria-labelledby="trash-table-caption"
            className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <table className="min-w-full border-collapse text-left text-sm">
              <caption id="trash-table-caption" className="sr-only">
                Deleted items in CloudVault Trash
              </caption>
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Name
                  </th>
                  <th scope="col" className="hidden px-4 py-3 sm:table-cell">
                    Original Location
                  </th>
                  <th scope="col" className="hidden px-4 py-3 md:table-cell">
                    Size / Type
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Deleted
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((item) => {
                  const isFolder = item.itemType === 'folder';
                  const isRestoring = restoringId === item.id;
                  return (
                    <tr key={`${item.itemType}-${item.id}`} className="hover:bg-slate-50/80">
                      <th scope="row" className="px-4 py-3.5 font-medium text-slate-900">
                        <div className="flex items-center gap-3">
                          {isFolder ? (
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                              <Folder className="h-5 w-5" aria-hidden="true" />
                            </span>
                          ) : (
                            <FileTypeIcon extension={item.extension || ''} mimeType={item.mimeType || ''} />
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">{item.name}</p>
                            <p className="text-xs font-normal text-slate-500">
                              {isFolder ? 'Folder' : item.extension?.toUpperCase() || 'File'}
                            </p>
                          </div>
                        </div>
                      </th>
                      <td className="hidden px-4 py-3.5 text-slate-600 sm:table-cell">
                        <span className="inline-flex items-center gap-1.5">
                          <span>{item.originalLocation || 'Root'}</span>
                          {item.parentDeleted && (
                            <StatusBadge tone="amber">Parent deleted</StatusBadge>
                          )}
                        </span>
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3.5 text-slate-600 md:table-cell">
                        {isFolder ? (
                          <StatusBadge tone="blue">Folder</StatusBadge>
                        ) : (
                          formatBytes(item.size || 0)
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-500">
                        {formatDate(item.deletedAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRestore(item)}
                            disabled={isRestoring}
                            aria-label={`Restore ${item.name}`}
                            className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-blue-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50"
                          >
                            {isRestoring ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPermanentDeleteTarget(item)}
                            disabled={isRestoring}
                            aria-label={`Delete ${item.name} permanently`}
                            className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-sm text-slate-600">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} items)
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

      <PermanentDeleteModal
        isOpen={Boolean(permanentDeleteTarget)}
        item={permanentDeleteTarget}
        onClose={() => setPermanentDeleteTarget(null)}
        onConfirm={handlePermanentDelete}
      />

      <EmptyTrashModal
        isOpen={isEmptyTrashOpen}
        totalItems={pagination.total}
        onClose={() => setIsEmptyTrashOpen(false)}
        onConfirm={handleEmptyTrash}
      />
    </div>
  );
}
