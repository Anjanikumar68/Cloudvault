import { Download, Eye, FolderInput, Pencil, Share2, Trash2 } from 'lucide-react';
import { formatBytes, formatDate } from '../../utils/formatters';
import { StatusBadge } from '../common/StatusBadge';
import { Card } from '../ui/Card';
import { FileTypeIcon, isPreviewableFile } from './FileTypeIcon';

export function FileCard({
  file,
  onPreview,
  onDownload,
  onShare,
  onRename,
  onMove,
  onDelete,
}) {
  const canPreview = isPreviewableFile(file);

  return (
    <Card className="flex flex-col justify-between gap-4 hover:border-blue-300">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <FileTypeIcon extension={file.extension} mimeType={file.mimeType} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900" title={file.originalName}>
              {file.originalName}
            </p>
            <p className="text-xs text-slate-500">
              {formatBytes(file.size)} · {formatDate(file.createdAt)}
            </p>
          </div>
        </div>
        <StatusBadge tone="slate">{file.extension?.toUpperCase()}</StatusBadge>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-1 border-t border-slate-100 pt-3">
        {canPreview && (
          <button
            type="button"
            onClick={() => onPreview(file)}
            aria-label={`Preview ${file.originalName}`}
            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-blue-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Preview</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onDownload(file)}
          aria-label={`Download ${file.originalName}`}
          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Download</span>
        </button>
        {onShare && (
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
        <button
          type="button"
          onClick={() => onRename(file)}
          aria-label={`Rename ${file.originalName}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
          title="Rename"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onMove(file)}
          aria-label={`Move ${file.originalName}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
          title="Move"
        >
          <FolderInput className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(file)}
          aria-label={`Delete ${file.originalName}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-blue-600"
          title="Delete"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </Card>
  );
}
