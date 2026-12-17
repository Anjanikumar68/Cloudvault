import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  Loader2,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { BrandLogo } from '../../components/common/BrandLogo';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FileTypeIcon, isPreviewableFile } from '../../components/files/FileTypeIcon';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  downloadPublicShareFile,
  fetchPublicSharePreviewBlobUrl,
  getPublicShareInfo,
  verifyPublicSharePassword,
} from '../../services/shareService';
import { formatBytes, formatDate } from '../../utils/formatters';

export function PublicSharedFilePage() {
  useDocumentTitle('Shared File');
  const { token } = useParams();

  const [isLoading, setIsLoading] = useState(true);
  const [linkError, setLinkError] = useState('');
  const [requiresPassword, setRequiresPassword] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [file, setFile] = useState(null);

  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  const [previewUrl, setPreviewUrl] = useState('');
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState('');

  const loadShareInfo = useCallback(async () => {
    if (!token) {
      setLinkError('Invalid share link.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLinkError('');
    try {
      const response = await getPublicShareInfo(token);
      const data = response?.data || {};
      setRequiresPassword(Boolean(data.requiresPassword));
      setIsAuthorized(Boolean(data.isAuthorized));
      setFile(data.file || null);
    } catch (err) {
      setLinkError(err.message || 'This share link is invalid, expired, or has been revoked.');
      setFile(null);
      setIsAuthorized(false);
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadShareInfo();
  }, [loadShareInfo]);

  useEffect(() => {
    if (!isAuthorized || !file || !isPreviewableFile(file) || !token) {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
      return undefined;
    }

    let cancelled = false;
    let createdUrl = '';

    setIsLoadingPreview(true);
    setPreviewError('');

    fetchPublicSharePreviewBlobUrl(token)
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
          setPreviewError(err.message || 'Unable to load preview.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingPreview(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [isAuthorized, file, token]);

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    if (!password) {
      setPasswordError('Please enter the share link password.');
      return;
    }

    setIsVerifying(true);
    setPasswordError('');
    try {
      const response = await verifyPublicSharePassword(token, password);
      setRequiresPassword(false);
      setIsAuthorized(true);
      setFile(response?.data?.file || null);
      setPassword('');
    } catch (err) {
      setPasswordError(err.message || 'Incorrect link password.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleDownload = async () => {
    if (!file || !token) return;
    try {
      await downloadPublicShareFile(token, file.originalName);
    } catch (err) {
      setPreviewError(err.message || 'Unable to download file.');
    }
  };

  const isPdf = file?.mimeType?.toLowerCase() === 'application/pdf';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/dashboard" className="inline-flex rounded-lg focus-visible:outline-2 focus-visible:outline-blue-600">
            <BrandLogo />
          </Link>
          <Link
            to="/login"
            className="text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            Sign in to CloudVault
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        {isLoading ? (
          <Card className="flex items-center justify-center py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
            <span>Validating share link...</span>
          </Card>
        ) : linkError ? (
          <Card className="mx-auto max-w-md py-10 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </span>
            <h1 className="mt-4 text-lg font-semibold text-slate-900">Link Unavailable</h1>
            <p className="mt-1.5 text-sm text-slate-600">{linkError}</p>
            <div className="mt-6">
              <Link
                to="/login"
                className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Go to CloudVault
              </Link>
            </div>
          </Card>
        ) : requiresPassword && !isAuthorized ? (
          <Card className="mx-auto max-w-md p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-lg font-semibold text-slate-900">Password Required</h1>
                <p className="text-xs text-slate-500">
                  Enter the password provided by the file owner to view this shared file.
                </p>
              </div>
            </div>

            <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
              <Input
                id="public-share-password"
                name="password"
                type="password"
                label="Link password"
                placeholder="Enter link password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (passwordError) setPasswordError('');
                }}
                error={passwordError}
                autoFocus
                required
              />

              <Button type="submit" size="lg" className="w-full" disabled={isVerifying}>
                {isVerifying ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  'Unlock File'
                )}
              </Button>
            </form>
          </Card>
        ) : file ? (
          <Card className="space-y-5">
            <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <FileTypeIcon extension={file.extension} mimeType={file.mimeType} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="truncate text-lg font-semibold text-slate-900">
                      {file.originalName}
                    </h1>
                    <StatusBadge tone="slate">Viewer</StatusBadge>
                  </div>
                  <p className="text-xs text-slate-500">
                    {file.extension?.toUpperCase()} · {formatBytes(file.size)} · Shared{' '}
                    {formatDate(file.createdAt)}
                  </p>
                </div>
              </div>

              <Button onClick={handleDownload}>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download File</span>
              </Button>
            </div>

            {isPreviewableFile(file) ? (
              <div className="flex min-h-[360px] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                {isLoadingPreview ? (
                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <Loader2 className="h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
                    <span>Loading preview...</span>
                  </div>
                ) : previewError ? (
                  <div className="flex flex-col items-center gap-2 px-4 text-center text-sm text-slate-600">
                    <AlertCircle className="h-6 w-6 text-amber-600" aria-hidden="true" />
                    <span>{previewError}</span>
                  </div>
                ) : previewUrl ? (
                  isPdf ? (
                    <iframe
                      src={previewUrl}
                      title={file.originalName}
                      className="h-[65vh] w-full border-0 bg-white"
                    />
                  ) : (
                    <img
                      src={previewUrl}
                      alt={file.originalName}
                      className="max-h-[65vh] w-auto object-contain"
                    />
                  )
                ) : null}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-6 py-12 text-center text-sm text-slate-600">
                Inline preview is available for PDF and image files. Use the Download button above to open this file.
              </div>
            )}
          </Card>
        ) : null}
      </main>
    </div>
  );
}
