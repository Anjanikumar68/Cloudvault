import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Download, Loader2, RefreshCw } from 'lucide-react';
import { downloadFile, fetchFilePreviewBlobUrl } from '../../services/fileService';
import { formatBytes } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { isPreviewableFile } from './FileTypeIcon';

export function FilePreviewModal({ isOpen, file, onClose }) {
  const [previewUrl, setPreviewUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const loadPreview = useCallback(async () => {
    if (!file || !isOpen) return undefined;
    if (!isPreviewableFile(file)) {
      setError('Preview is only supported for PDF and image files.');
      return undefined;
    }

    setIsLoading(true);
    setError('');
    try {
      const objectUrl = await fetchFilePreviewBlobUrl(file.id);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return objectUrl;
      });
      return objectUrl;
    } catch (err) {
      setError(err.message || 'Unable to load file preview.');
      return undefined;
    } finally {
      setIsLoading(false);
    }
  }, [file, isOpen]);

  useEffect(() => {
    if (!isOpen || !file) {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
      setError('');
      return undefined;
    }

    let cancelled = false;
    let createdUrl = '';

    setIsLoading(true);
    setError('');

    if (!isPreviewableFile(file)) {
      setIsLoading(false);
      setError('Preview is only supported for PDF and image files.');
      return undefined;
    }

    fetchFilePreviewBlobUrl(file.id)
      .then((objectUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        createdUrl = objectUrl;
        setPreviewUrl(objectUrl);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || 'Unable to load file preview.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isOpen, file]);

  const handleClose = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
    }
    onClose();
  };

  const isPdf = file?.mimeType?.toLowerCase() === 'application/pdf';

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={file?.originalName || 'File Preview'}
      description={file ? `${file.extension?.toUpperCase()} · ${formatBytes(file.size)}` : ''}
      size="xl"
    >
      <div className="space-y-4">
        <div className="flex min-h-[360px] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
              <span>Loading preview...</span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3 px-4 text-center">
              <AlertCircle className="h-8 w-8 text-amber-600" aria-hidden="true" />
              <p className="text-sm text-slate-700">{error}</p>
              {file && isPreviewableFile(file) && (
                <Button variant="secondary" size="sm" onClick={loadPreview}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Retry Preview</span>
                </Button>
              )}
            </div>
          ) : previewUrl ? (
            isPdf ? (
              <iframe
                src={previewUrl}
                title={file?.originalName || 'PDF Preview'}
                className="h-[65vh] w-full border-0 bg-white"
              />
            ) : (
              <img
                src={previewUrl}
                alt={file?.originalName || 'Image preview'}
                className="max-h-[65vh] w-auto object-contain"
              />
            )
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2.5">
          {file && (
            <Button
              variant="secondary"
              onClick={() => downloadFile(file.id, file.originalName)}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download</span>
            </Button>
          )}
          <Button onClick={handleClose}>Close</Button>
        </div>
      </div>
    </Modal>
  );
}
