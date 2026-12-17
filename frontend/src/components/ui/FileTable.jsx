import { FileText, MoreHorizontal } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { formatBytes } from '../../utils/formatters';

function getStatusTone(status) {
  if (status === 'Shared' || status === 'Can edit') return 'blue';
  if (status === 'View only') return 'slate';
  if (status?.startsWith('Expires')) return 'amber';
  return 'slate';
}

export function FileTable({
  items,
  caption = 'CloudVault files list',
  headingId = 'file-table-heading',
  actionLabel = 'File options',
}) {
  return (
    <div
      role="region"
      tabIndex={0}
      aria-labelledby={headingId}
      className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs focus-visible:outline-2 focus-visible:outline-blue-600"
    >
      <table className="min-w-full border-collapse text-left text-sm">
        <caption id={headingId} className="sr-only">
          {caption}
        </caption>
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3">
              Name
            </th>
            <th scope="col" className="hidden px-4 py-3 sm:table-cell">
              Location
            </th>
            <th scope="col" className="px-4 py-3">
              Size
            </th>
            <th scope="col" className="hidden px-4 py-3 md:table-cell">
              Modified
            </th>
            <th scope="col" className="px-4 py-3">
              Status
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {items.map((item) => (
            <tr key={item.id} className="hover:bg-slate-50/80">
              <th scope="row" className="px-4 py-3.5 font-medium text-slate-900">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{item.name}</p>
                    <p className="truncate text-xs font-normal text-slate-500">{item.type}</p>
                  </div>
                </div>
              </th>
              <td className="hidden px-4 py-3.5 text-slate-600 sm:table-cell">{item.folder}</td>
              <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                {formatBytes(item.sizeBytes)}
              </td>
              <td className="hidden whitespace-nowrap px-4 py-3.5 text-slate-500 md:table-cell">
                {item.modifiedAt}
              </td>
              <td className="whitespace-nowrap px-4 py-3.5">
                <StatusBadge tone={getStatusTone(item.status)}>{item.status}</StatusBadge>
              </td>
              <td className="px-4 py-3.5 text-right">
                <button
                  type="button"
                  aria-label={`${actionLabel} for ${item.name}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
