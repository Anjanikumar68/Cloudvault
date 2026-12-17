import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

export function PermanentDeleteModal({ isOpen, item, onClose, onConfirm }) {
  const [error, setError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setError('');
      setIsDeleting(false);
    }
  }, [isOpen]);

  const handleConfirm = async () => {
    if (!item) return;
    setIsDeleting(true);
    setError('');

    try {
      await onConfirm(item);
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to permanently delete item.');
    } finally {
      setIsDeleting(false);
    }
  };

  const isFolder = item?.itemType === 'folder';

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isDeleting && onClose()}
      title={isFolder ? 'Delete Folder Permanently' : 'Delete File Permanently'}
      description={
        item
          ? isFolder
            ? `Permanently delete "${item.name}" along with all deleted subfolders and files inside it? This action cannot be undone.`
            : `Permanently delete "${item.name}"? The stored file will be removed and cannot be recovered.`
          : 'Confirm permanent deletion.'
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Permanent deletion removes both database metadata and physical storage files.</span>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5">
          <Button variant="secondary" onClick={onClose} disabled={isDeleting} autoFocus>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirm} disabled={isDeleting}>
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Deleting...</span>
              </>
            ) : (
              'Delete Permanently'
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function EmptyTrashModal({ isOpen, totalItems, onClose, onConfirm }) {
  const [error, setError] = useState('');
  const [isEmptying, setIsEmptying] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setError('');
      setIsEmptying(false);
    }
  }, [isOpen]);

  const handleConfirm = async () => {
    setIsEmptying(true);
    setError('');

    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to empty Trash.');
    } finally {
      setIsEmptying(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isEmptying && onClose()}
      title="Empty Trash"
      description={`Permanently delete all ${totalItems} deleted ${
        totalItems === 1 ? 'item' : 'items'
      } in Trash? This action cannot be undone.`}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>All trashed files and folders will be permanently erased from CloudVault.</span>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5">
          <Button variant="secondary" onClick={onClose} disabled={isEmptying} autoFocus>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirm} disabled={isEmptying}>
            {isEmptying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Emptying...</span>
              </>
            ) : (
              'Empty Trash'
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
