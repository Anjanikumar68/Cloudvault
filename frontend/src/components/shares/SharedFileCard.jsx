import { formatBytes, formatDate } from '../../utils/formatters';
import { StatusBadge } from '../common/StatusBadge';
import { FileTypeIcon } from '../files/FileTypeIcon';
import { Card } from '../ui/Card';
import { SharedFileActions } from './SharedFileActions';

export function SharedFileCard({
  mode = 'received',
  share,
  busy = false,
  onPreview,
  onDownload,
  onRename,
  onPermissionChange,
  onRevoke,
}) {
  const { file } = share;
  const partyLabel =
    mode === 'sent'
      ? share.shareType === 'link'
        ? 'Public Link'
        : share.sharedWith?.name || share.sharedWith?.email || 'Recipient'
      : share.owner?.name || share.owner?.email || 'Owner';

  return (
    <Card className="flex flex-col justify-between gap-4 hover:border-blue-300">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <FileTypeIcon extension={file.extension} mimeType={file.mimeType} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900" title={file.originalName}>
              {file.originalName}
            </p>
            <p className="truncate text-xs text-slate-500">
              {mode === 'sent' ? `To: ${partyLabel}` : `From: ${partyLabel}`}
            </p>
            <p className="text-xs text-slate-500">
              {formatBytes(file.size)} · Shared {formatDate(share.sharedAt)}
            </p>
          </div>
        </div>
        <StatusBadge tone={share.permission === 'editor' ? 'blue' : 'slate'}>
          {share.permission}
        </StatusBadge>
      </div>

      <div className="border-t border-slate-100 pt-3">
        <SharedFileActions
          mode={mode}
          share={share}
          busy={busy}
          onPreview={onPreview}
          onDownload={onDownload}
          onRename={onRename}
          onPermissionChange={onPermissionChange}
          onRevoke={onRevoke}
        />
      </div>
    </Card>
  );
}
