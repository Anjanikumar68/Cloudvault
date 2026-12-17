import { Download, Eye, FolderInput, Pencil, Share2, Trash2 } from 'lucide-react';
import { formatBytes, formatDate } from '../../utils/formatters';
import { StatusBadge } from '../common/StatusBadge';
import { FileTypeIcon, isPreviewableFile } from './FileTypeIcon';

export function FileList({
  files,
  caption = 'CloudVault files list',
  headingId = 'file-list-caption',
  onPreview,
  onDownload,
  onShare,
  onRename,
  onMove,
  onDelete,
  compact = false,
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
              Type
            </th>
            <th scope="col" className="px-4 py-3">
              Size
            </th>
            <th scope="col" className="hidden px-4 py-3 md:table-cell">
              Uploaded
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {files.map((file) => {
            const canPreview = isPreviewableFile(file);
            return (
              <tr key={file.id} className="hover:bg-slate-50/80">
                <th scope="row" className="px-4 py-3.5 font-medium text-slate-900">
                  <div className="flex items-center gap-3">
                    <FileTypeIcon extension={file.extension} mimeType={file.mimeType} />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{file.originalName}</p>
                      {file.folderName && (
                        <p className="truncate text-xs font-normal text-slate-500">
                          {file.folderName}
                        </p>
                      )}
                    </div>
                  </div>
                </th>
                <td className="hidden px-4 py-3.5 sm:table-cell">
                  <StatusBadge tone="slate">{file.extension?.toUpperCase()}</StatusBadge>
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                  {formatBytes(file.size)}
                </td>
                <td className="hidden whitespace-nowrap px-4 py-3.5 text-slate-500 md:table-cell">
                  {formatDate(file.createdAt)}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    {canPreview && onPreview && (
                      <button
                        type="button"
                        onClick={() => onPreview(file)}
                        aria-label={`Preview ${file.originalName}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-blue-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600"
                        title="Preview"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        {!compact && <span className="hidden lg:inline">Preview</span>}
                      </button>
                    )}
                    {onDownload && (
                      <button
                        type="button"
                        onClick={() => onDownload(file)}
                        aria-label={`Download ${file.originalName}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
                        title="Download"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {!compact && <span className="hidden lg:inline">Download</span>}
                      </button>
                    )}
                    {!compact && onShare && (
                      <button
                        type="button"
                        onClick={() => onShare(file)}
                        aria-label={`Share ${file.originalName}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-600"
                        title="Share"
                      >
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    {!compact && onRename && (
                      <button
                        type="button"
                        onClick={() => onRename(file)}
                        aria-label={`Rename ${file.originalName}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
                        title="Rename"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    {!compact && onMove && (
                      <button
                        type="button"
                        onClick={() => onMove(file)}
                        aria-label={`Move ${file.originalName}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
                        title="Move"
                      >
                        <FolderInput className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    {!compact && onDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(file)}
                        aria-label={`Delete ${file.originalName}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-blue-600"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
