import { Loader2, UserX } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { SharePermissionSelect } from './SharePermissionSelect';

export function SharedUsersList({
  shares,
  busyShareId = '',
  onPermissionChange,
  onRevoke,
}) {
  const activeShares = shares.filter((share) => share.status === 'active');

  if (activeShares.length === 0) {
    return (
      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
        Not shared with any specific users yet.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
      {activeShares.map((share) => {
        const isBusy = busyShareId === share.id;
        return (
          <li
            key={share.id}
            className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">
                {share.sharedWith?.name || 'Registered User'}
              </p>
              <p className="truncate text-xs text-slate-500">{share.sharedWith?.email}</p>
            </div>

            <div className="flex items-center gap-2">
              <StatusBadge tone="green">Active</StatusBadge>
              <SharePermissionSelect
                value={share.permission}
                disabled={isBusy}
                ariaLabel={`Change permission for ${share.sharedWith?.email || 'user'}`}
                onChange={(nextPermission) => onPermissionChange(share.id, nextPermission)}
              />
              <button
                type="button"
                onClick={() => onRevoke(share.id)}
                disabled={isBusy}
                aria-label={`Revoke access for ${share.sharedWith?.email || 'user'}`}
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50"
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Revoke</span>
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
