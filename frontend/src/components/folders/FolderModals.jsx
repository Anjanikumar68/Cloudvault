import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';

export function FolderFormModal({
  isOpen,
  mode = 'create',
  initialName = '',
  parentFolderName = null,
  onClose,
  onSubmit,
}) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName(initialName);
      setError('');
      setIsSubmitting(false);
    }
  }, [isOpen, initialName]);

  const isRename = mode === 'rename';
  const title = isRename ? 'Rename Folder' : 'Create New Folder';
  const description = isRename
    ? 'Update the name of this folder.'
    : parentFolderName
      ? `Create a nested folder inside "${parentFolderName}".`
      : 'Create a new folder at the root of your CloudVault workspace.';

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmed = name.trim();

    if (!trimmed) {
      setError('Folder name is required.');
      return;
    }
    if (trimmed.length > 100) {
      setError('Folder name must not exceed 100 characters.');
      return;
    }
    if (trimmed.includes('/')) {
      setError('Folder name cannot contain "/".');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      await onSubmit(trimmed);
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to save folder.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} description={description}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          id={isRename ? 'rename-folder-name' : 'create-folder-name'}
          name="folderName"
          label="Folder name"
          placeholder="e.g. Project Documents"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (error) setError('');
          }}
          error={error}
          maxLength={100}
          autoFocus
          required
        />

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{isRename ? 'Saving...' : 'Creating...'}</span>
              </>
            ) : isRename ? (
              'Save Name'
            ) : (
              'Create Folder'
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function DeleteFolderModal({ isOpen, folder, onClose, onConfirm }) {
  const [error, setError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setError('');
      setIsDeleting(false);
    }
  }, [isOpen]);

  const handleConfirm = async () => {
    if (!folder) return;
    setIsDeleting(true);
    setError('');

    try {
      await onConfirm(folder.id);
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to delete folder.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Delete Folder"
      description={
        folder
          ? `Are you sure you want to delete "${folder.name}"? Any subfolders inside it will also be moved out of active view (soft delete).`
          : 'Confirm folder deletion.'
      }
    >
      <div className="space-y-4">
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
              'Delete Folder'
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
