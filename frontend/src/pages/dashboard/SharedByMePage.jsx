import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FileTypeIcon } from '../../components/files/FileTypeIcon';
import { SharedFileActions } from '../../components/shares/SharedFileActions';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  getSharedByMe,
  revokeShareLink,
  revokeUserShare,
  updateSharePermission,
} from '../../services/shareService';
import { formatBytes, formatDate } from '../../utils/formatters';

const TABS = [
  { id: 'all', label: 'All Shares' },
  { id: 'user', label: 'User Shares' },
  { id: 'link', label: 'Public Links' },
];

const PAGE_LIMIT = 15;

function getStatusTone(status) {
  if (status === 'active') return 'green';
  if (status === 'expired') return 'amber';
  return 'slate';
}

export function SharedByMePage() {
  useDocumentTitle('Shared By Me');

  const [activeTab, setActiveTab] = useState('all');
  const [shares, setShares] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1, hasMore: false });
  const [page, setPage] = useState(1);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadSent = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      const response = await getSharedByMe({
        search: debouncedSearch,
        page,
        limit: PAGE_LIMIT,
        sortOrder,
        shareType: activeTab,
      });

      setShares(response?.data?.shares ?? []);
      setPagination(
        response?.data?.pagination ?? { page: 1, total: 0, totalPages: 1, hasMore: false }
      );
    } catch (err) {
      setError(err.message || 'Unable to load your shared files.');
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, page, sortOrder, activeTab]);

  useEffect(() => {
    loadSent();
  }, [loadSent]);

  const handlePermissionChange = async (shareId, nextPermission) => {
    setBusyId(shareId);
    setFeedback(null);
    try {
      await updateSharePermission(shareId, nextPermission);
      setFeedback({ type: 'success', message: 'Share permission updated.' });
      await loadSent();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to update permission.' });
    } finally {
      setBusyId('');
    }
  };

  const handleRevoke = async (share) => {
    setBusyId(share.id);
    setFeedback(null);
    try {
      if (share.shareType === 'link') {
        await revokeShareLink(share.id);
      } else {
        await revokeUserShare(share.id);
      }
      setFeedback({
        type: 'success',
        message: `Access revoked for "${share.file.originalName}".`,
      });
      await loadSent();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to revoke share.' });
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shared By Me"
        description="Manage permissions, shareable links, and revoke access for files you have shared."
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Filter sent shares"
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
                onClick={() => {
                  setActiveTab(tab.id);
                  setPage(1);
                }}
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
              <label htmlFor="shared-by-me-search" className="sr-only">
                Search sent shares
              </label>
              <Search
                className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="shared-by-me-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search file or recipient..."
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

          <label htmlFor="shared-by-me-sort" className="sr-only">
            Sort sent shares
          </label>
          <select
            id="shared-by-me-sort"
            value={sortOrder}
            onChange={(event) => {
              setSortOrder(event.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <option value="desc">Newest shares</option>
            <option value="asc">Oldest shares</option>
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
          <Button variant="secondary" size="sm" onClick={loadSent}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </Card>
      )}

      {isLoading ? (
        <Card className="flex items-center justify-center py-14 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
          <span>Loading sent shares...</span>
        </Card>
      ) : shares.length === 0 ? (
        <EmptyState
          icon={Share2}
          title={debouncedSearch ? 'No matching shares' : 'No shared files yet'}
          description={
            debouncedSearch
              ? `No shares matched "${debouncedSearch}".`
              : 'Share any file from My Files or My Folders to manage access here.'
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
            aria-labelledby="shared-by-me-table-caption"
            className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <table className="min-w-full border-collapse text-left text-sm">
              <caption id="shared-by-me-table-caption" className="sr-only">
                Files and links shared by you
              </caption>
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    File
                  </th>
                  <th scope="col" className="hidden px-4 py-3 sm:table-cell">
                    Recipient / Type
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="hidden px-4 py-3 md:table-cell">
                    Shared Date
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Manage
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
                      {share.shareType === 'link' ? (
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <Link2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
                          <span className="font-medium">Public Link</span>
                          {share.hasPassword && (
                            <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          )}
                        </div>
                      ) : (
                        <div>
                          <p className="font-medium text-slate-800">{share.sharedWith?.name}</p>
                          <p className="text-xs text-slate-500">{share.sharedWith?.email}</p>
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge tone={getStatusTone(share.status)}>{share.status}</StatusBadge>
                        <StatusBadge tone={share.permission === 'editor' ? 'blue' : 'slate'}>
                          {share.permission}
                        </StatusBadge>
                      </div>
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3.5 text-slate-500 md:table-cell">
                      {formatDate(share.sharedAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <SharedFileActions
                        mode="sent"
                        share={share}
                        busy={busyId === share.id}
                        onPermissionChange={handlePermissionChange}
                        onRevoke={handleRevoke}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-sm text-slate-600">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} shares)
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
    </div>
  );
}
