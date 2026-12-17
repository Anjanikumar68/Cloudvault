import { Download, Eye, Loader2, Pencil, Trash2 } from 'lucide-react';
import { isPreviewableFile } from '../files/FileTypeIcon';
import { SharePermissionSelect } from './SharePermissionSelect';

export function SharedFileActions({
  mode = 'received',
  share,
  busy = false,
  onPreview,
  onDownload,
  onRename,
  onPermissionChange,
  onRevoke,
}) {
  const file = share.file;
  const canPreview = isPreviewableFile(file);

  if (mode === 'sent') {
    return (
      <div className="flex flex-wrap items-center justify-end gap-2">
        {share.shareType === 'user' && share.status === 'active' && onPermissionChange && (
          <SharePermissionSelect
            value={share.permission}
            disabled={busy}
            ariaLabel={`Change permission for ${file.originalName}`}
            onChange={(nextPermission) => onPermissionChange(share.id, nextPermission)}
          />
        )}
        {share.status === 'active' && onRevoke && (
          <button
            type="button"
            onClick={() => onRevoke(share)}
            disabled={busy}
            aria-label={`Revoke share for ${file.originalName}`}
            className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Revoke</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      {canPreview && onPreview && (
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
      {onDownload && (
        <button
          type="button"
          onClick={() => onDownload(file)}
          aria-label={`Download ${file.originalName}`}
          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Download</span>
        </button>
      )}
      {share.permission === 'editor' && onRename && (
        <button
          type="button"
          onClick={() => onRename(file)}
          aria-label={`Rename ${file.originalName}`}
          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Rename</span>
        </button>
      )}
    </div>
  );
}
