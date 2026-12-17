import { useEffect, useRef, useState } from 'react';
import { Loader2, Upload, X } from 'lucide-react';
import { uploadFiles } from '../../services/fileService';
import { formatBytes } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { UploadProgress } from './UploadProgress';

const ALLOWED_EXTENSIONS = new Set([
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'txt',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
]);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_FILES_PER_BATCH = 10;

function validateClientFile(file) {
  const parts = file.name.split('.');
  const ext = parts.length > 1 ? parts.pop().toLowerCase() : '';
  if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
    return `"${file.name}" has an unsupported file type.`;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `"${file.name}" exceeds the 10 MB per-file limit.`;
  }
  return null;
}

export function FileUploadModal({
  isOpen,
  folderId = null,
  folderName = null,
  onClose,
  onUploaded,
}) {
  const fileInputRef = useRef(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSelectedFiles([]);
      setIsDragging(false);
      setIsUploading(false);
      setProgress(0);
      setError('');
    }
  }, [isOpen]);

  const addFiles = (incomingList) => {
    const incoming = Array.from(incomingList || []);
    if (incoming.length === 0) return;

    const next = [...selectedFiles];
    for (const file of incoming) {
      const validationError = validateClientFile(file);
      if (validationError) {
        setError(validationError);
        return;
      }
      if (!next.some((existing) => existing.name === file.name && existing.size === file.size)) {
        next.push(file);
      }
    }

    if (next.length > MAX_FILES_PER_BATCH) {
      setError(`You can upload at most ${MAX_FILES_PER_BATCH} files at once.`);
      return;
    }

    setError('');
    if (import.meta.env.DEV) {
      console.debug('[CloudVault Upload] Updating selectedFiles state', {
        count: next.length,
        files: next.map((f) => ({ name: f.name, size: f.size, type: f.type })),
      });
    }
    setSelectedFiles(next);
  };

  const removeFile = (indexToRemove) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    addFiles(event.dataTransfer.files);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (import.meta.env.DEV) {
      console.debug('[CloudVault Upload] Upload handler entered', {
        selectedCount: selectedFiles.length,
        folderId: folderId || null,
      });
    }
    if (selectedFiles.length === 0) {
      setError('Please select at least one file to upload.');
      return;
    }

    setIsUploading(true);
    setProgress(0);
    setError('');

    try {
      await uploadFiles({
        files: selectedFiles,
        folderId,
        onUploadProgress: setProgress,
      });
      await onUploaded?.();
      onClose();
    } catch (err) {
      if (import.meta.env.DEV) {
        console.debug('[CloudVault Upload] Upload handler caught error', {
          message: err.message,
        });
      }
      setError(err.message || 'Failed to upload files. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isUploading && onClose()}
      title="Upload Files"
      description={
        folderName
          ? `Files will be uploaded into "${folderName}".`
          : 'Files will be uploaded to your CloudVault root workspace.'
      }
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            if (!isUploading) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
            isDragging
              ? 'border-blue-500 bg-blue-50/70'
              : 'border-slate-300 bg-slate-50 hover:border-slate-400'
          }`}
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <Upload className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-medium text-slate-900">
            Drag and drop files here, or{' '}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="font-semibold text-blue-600 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              browse files
            </button>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Supported: PDF, PNG, JPG, WEBP, TXT, DOC/X, XLS/X, PPT/X (max 10 MB per file)
          </p>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => {
              if (import.meta.env.DEV) {
                console.debug('[CloudVault Upload] File input onChange fired', {
                  count: event.target.files?.length ?? 0,
                  names: Array.from(event.target.files || []).map((f) => f.name),
                });
              }
              addFiles(event.target.files);
              event.target.value = '';
            }}
            className="sr-only"
            aria-label="Choose files to upload"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {selectedFiles.length > 0 && (
          <ul className="max-h-48 divide-y divide-slate-200 overflow-y-auto rounded-xl border border-slate-200 bg-white">
            {selectedFiles.map((file, index) => (
              <li
                key={`${file.name}-${file.size}`}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-900">{file.name}</p>
                  <p className="text-xs text-slate-500">{formatBytes(file.size)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => removeFile(index)}
                  disabled={isUploading}
                  aria-label={`Remove ${file.name}`}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {isUploading && <UploadProgress progress={progress} fileCount={selectedFiles.length} />}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <Button variant="secondary" onClick={onClose} disabled={isUploading}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isUploading || selectedFiles.length === 0}
            onClick={() => {
              if (import.meta.env.DEV) {
                console.debug('[CloudVault Upload] Upload button clicked', {
                  selectedCount: selectedFiles.length,
                });
              }
            }}
          >
            {isUploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Uploading...</span>
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>
                  Upload {selectedFiles.length > 0 ? `(${selectedFiles.length})` : ''}
                </span>
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
