import { useEffect, useState } from 'react';
import { Folder, Loader2 } from 'lucide-react';
import { getFolders } from '../../services/folderService';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';

export function FileRenameModal({ isOpen, file, onClose, onSubmit }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && file) {
      setName(file.originalName || '');
      setError('');
      setIsSubmitting(false);
    }
  }, [isOpen, file]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('File name is required.');
      return;
    }
    if (trimmed.length > 255) {
      setError('File name must not exceed 255 characters.');
      return;
    }
    if (trimmed.includes('/') || trimmed.includes('\\')) {
      setError('File name cannot contain "/" or "\\".');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      await onSubmit(file.id, trimmed);
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to rename file.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Rename File"
      description="Update the display name of this file."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          id="rename-file-name"
          name="originalName"
          label="File name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (error) setError('');
          }}
          error={error}
          maxLength={255}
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
                <span>Saving...</span>
              </>
            ) : (
              'Save Name'
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function FileMoveModal({ isOpen, file, onClose, onSubmit }) {
  const [folders, setFolders] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [isLoadingFolders, setIsLoadingFolders] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !file) return undefined;

    let active = true;
    setSelectedFolderId(file.folderId || '');
    setError('');
    setIsLoadingFolders(true);

    getFolders({ parentFolderId: 'all' })
      .then((res) => {
        if (!active) return;
        setFolders(res?.data?.folders ?? []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Unable to load destination folders.');
      })
      .finally(() => {
        if (active) setIsLoadingFolders(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, file]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!file) return;

    setIsSubmitting(true);
    setError('');
    try {
      await onSubmit(file.id, selectedFolderId || null);
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to move file.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Move File"
      description={
        file ? `Choose a destination folder for "${file.originalName}".` : 'Select destination.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {isLoadingFolders ? (
          <div className="flex items-center justify-center py-6 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
            <span>Loading folders...</span>
          </div>
        ) : (
          <div className="space-y-1.5">
            <label htmlFor="move-file-destination" className="block text-sm font-medium text-slate-700">
              Destination folder
            </label>
            <div className="relative">
              <Folder
                className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <select
                id="move-file-destination"
                value={selectedFolderId}
                onChange={(event) => setSelectedFolderId(event.target.value)}
                className="block w-full min-h-11 rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <option value="">Root Workspace (No Folder)</option>
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting || isLoadingFolders}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Moving...</span>
              </>
            ) : (
              'Move File'
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function FileDeleteModal({ isOpen, file, onClose, onConfirm }) {
  const [error, setError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setError('');
      setIsDeleting(false);
    }
  }, [isOpen]);

  const handleConfirm = async () => {
    if (!file) return;
    setIsDeleting(true);
    setError('');

    try {
      await onConfirm(file.id);
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to delete file.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Delete File"
      description={
        file
          ? `Are you sure you want to delete "${file.originalName}"? The file will be removed from your workspace and local storage.`
          : 'Confirm file deletion.'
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
              'Delete File'
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
