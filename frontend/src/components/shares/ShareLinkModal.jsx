import { useEffect, useState } from 'react';
import { Check, Copy, Link2, Loader2, Lock, Trash2 } from 'lucide-react';
import { createShareLink, revokeShareLink } from '../../services/shareService';
import { formatDate } from '../../utils/formatters';
import { StatusBadge } from '../common/StatusBadge';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';

function getStatusTone(status) {
  if (status === 'active') return 'green';
  if (status === 'expired') return 'amber';
  return 'slate';
}

export function ShareLinkModal({
  isOpen,
  file,
  linkShares = [],
  onClose,
  onLinksChanged,
}) {
  const [expiresAt, setExpiresAt] = useState('');
  const [password, setPassword] = useState('');
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [revokingId, setRevokingId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setExpiresAt('');
      setPassword('');
      setGeneratedUrl('');
      setCopied(false);
      setError('');
      setIsCreating(false);
      setRevokingId('');
    }
  }, [isOpen, file]);

  const handleCreateLink = async (event) => {
    event.preventDefault();
    if (!file) return;

    if (password && password.length < 4) {
      setError('Link password must be at least 4 characters.');
      return;
    }

    setIsCreating(true);
    setError('');
    setGeneratedUrl('');
    setCopied(false);

    try {
      const response = await createShareLink({
        fileId: file.id,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
        password: password || '',
      });
      setGeneratedUrl(response?.data?.shareUrl || '');
      setPassword('');
      setExpiresAt('');
      await onLinksChanged?.();
    } catch (err) {
      setError(err.message || 'Unable to generate share link.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedUrl) return;
    try {
      await navigator.clipboard.writeText(generatedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Unable to copy automatically. Please copy the link manually.');
    }
  };

  const handleRevoke = async (linkId) => {
    setRevokingId(linkId);
    setError('');
    try {
      await revokeShareLink(linkId);
      await onLinksChanged?.();
    } catch (err) {
      setError(err.message || 'Unable to revoke share link.');
    } finally {
      setRevokingId('');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Shareable Link"
      description={
        file
          ? `Create a viewer-only public link for "${file.originalName}".`
          : 'Manage public shareable links.'
      }
      size="lg"
    >
      <div className="space-y-5">
        <form onSubmit={handleCreateLink} className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="share-link-expiry"
              name="expiresAt"
              type="datetime-local"
              label="Expiration date (optional)"
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
            />
            <Input
              id="share-link-password"
              name="password"
              type="password"
              label="Password protection (optional)"
              placeholder="Minimum 4 characters"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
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

          <div className="flex justify-end">
            <Button type="submit" disabled={isCreating}>
              {isCreating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  <span>Generate Viewer Link</span>
                </>
              )}
            </Button>
          </div>
        </form>

        {generatedUrl && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-xs font-semibold text-emerald-900">
              Link created! Copy it now — raw tokens are never stored and cannot be viewed again.
            </p>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={generatedUrl}
                aria-label="Generated shareable link"
                className="h-10 flex-1 rounded-lg border border-emerald-300 bg-white px-3 text-xs text-slate-800"
              />
              <Button variant="secondary" size="sm" onClick={handleCopy}>
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Existing Links ({linkShares.length})
          </h3>
          {linkShares.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
              No share links created for this file yet.
            </p>
          ) : (
            <ul className="max-h-48 divide-y divide-slate-200 overflow-y-auto rounded-xl border border-slate-200 bg-white">
              {linkShares.map((link) => (
                <li
                  key={link.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={getStatusTone(link.status)}>{link.status}</StatusBadge>
                      <span className="font-medium text-slate-700">Viewer link</span>
                      {link.hasPassword && (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Password protected
                        </span>
                      )}
                    </div>
                    <p className="text-slate-500">
                      Created {formatDate(link.createdAt)}
                      {link.expiresAt ? ` · Expires ${formatDate(link.expiresAt)}` : ' · No expiry'}
                    </p>
                  </div>

                  {link.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(link.id)}
                      disabled={revokingId === link.id}
                      className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      {revokingId === link.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>Revoke</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
