import { useCallback, useEffect, useState } from 'react';
import { Link2, Loader2, UserPlus } from 'lucide-react';
import {
  getFileShares,
  revokeUserShare,
  searchUsersByEmail,
  shareFileWithUser,
  updateSharePermission,
} from '../../services/shareService';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { ShareLinkModal } from './ShareLinkModal';
import { SharePermissionSelect } from './SharePermissionSelect';
import { SharedUsersList } from './SharedUsersList';

export function ShareFileModal({ isOpen, file, onClose }) {
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState('viewer');
  const [suggestions, setSuggestions] = useState([]);

  const [userShares, setUserShares] = useState([]);
  const [linkShares, setLinkShares] = useState([]);
  const [isLoadingShares, setIsLoadingShares] = useState(false);

  const [isSharing, setIsSharing] = useState(false);
  const [busyShareId, setBusyShareId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);

  const loadShares = useCallback(async () => {
    if (!file) return;
    setIsLoadingShares(true);
    try {
      const response = await getFileShares(file.id);
      setUserShares(response?.data?.userShares ?? []);
      setLinkShares(response?.data?.linkShares ?? []);
    } catch (err) {
      setError(err.message || 'Unable to load sharing details.');
    } finally {
      setIsLoadingShares(false);
    }
  }, [file]);

  useEffect(() => {
    if (isOpen && file) {
      setEmail('');
      setPermission('viewer');
      setSuggestions([]);
      setError('');
      setSuccess('');
      loadShares();
    }
  }, [isOpen, file, loadShares]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const trimmed = email.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return undefined;
    }

    let active = true;
    const timer = setTimeout(() => {
      searchUsersByEmail(trimmed)
        .then((res) => {
          if (active) {
            setSuggestions(res?.data?.users ?? []);
          }
        })
        .catch(() => {
          if (active) setSuggestions([]);
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [email, isOpen]);

  const handleShareSubmit = async (event) => {
    event.preventDefault();
    if (!file) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter a registered user email.');
      return;
    }

    setIsSharing(true);
    setError('');
    setSuccess('');

    try {
      await shareFileWithUser({
        fileId: file.id,
        email: trimmedEmail,
        permission,
      });
      setEmail('');
      setSuggestions([]);
      setSuccess(`Shared "${file.originalName}" with ${trimmedEmail}.`);
      await loadShares();
    } catch (err) {
      setError(err.message || 'Unable to share file.');
    } finally {
      setIsSharing(false);
    }
  };

  const handlePermissionChange = async (shareId, nextPermission) => {
    setBusyShareId(shareId);
    setError('');
    setSuccess('');
    try {
      await updateSharePermission(shareId, nextPermission);
      setSuccess('Permission updated.');
      await loadShares();
    } catch (err) {
      setError(err.message || 'Unable to update permission.');
    } finally {
      setBusyShareId('');
    }
  };

  const handleRevoke = async (shareId) => {
    setBusyShareId(shareId);
    setError('');
    setSuccess('');
    try {
      await revokeUserShare(shareId);
      setSuccess('User access revoked.');
      await loadShares();
    } catch (err) {
      setError(err.message || 'Unable to revoke access.');
    } finally {
      setBusyShareId('');
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen && !isLinkModalOpen}
        onClose={onClose}
        title={file ? `Share "${file.originalName}"` : 'Share File'}
        description="Invite registered CloudVault users or generate a secure shareable link."
        size="lg"
      >
        <div className="space-y-5">
          <form onSubmit={handleShareSubmit} className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="relative flex-1">
                <Input
                  id="share-recipient-email"
                  name="email"
                  type="email"
                  label="Recipient email"
                  placeholder="colleague@company.com"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (error) setError('');
                  }}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />

                {suggestions.length > 0 && (
                  <ul
                    aria-label="Matching users"
                    className="absolute z-20 mt-1 max-h-40 w-full divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg"
                  >
                    {suggestions.map((user) => (
                      <li key={user.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setEmail(user.email);
                            setSuggestions([]);
                          }}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-blue-50"
                        >
                          <span className="font-medium text-slate-900">{user.name}</span>
                          <span className="text-slate-500">{user.email}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="share-permission-select" className="block text-sm font-medium text-slate-700">
                  Permission
                </label>
                <SharePermissionSelect
                  id="share-permission-select"
                  value={permission}
                  onChange={setPermission}
                  className="min-h-11 px-3 text-sm"
                />
              </div>

              <Button type="submit" size="lg" disabled={isSharing}>
                {isSharing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Sharing...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    <span>Share</span>
                  </>
                )}
              </Button>
            </div>
          </form>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          {success && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
            >
              {success}
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              People With Access
            </h3>
            {isLoadingShares ? (
              <div className="flex items-center justify-center py-6 text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
                <span>Loading shared users...</span>
              </div>
            ) : (
              <SharedUsersList
                shares={userShares}
                busyShareId={busyShareId}
                onPermissionChange={handlePermissionChange}
                onRevoke={handleRevoke}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setIsLinkModalOpen(true)}>
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span>Manage Shareable Links ({linkShares.filter((l) => l.status === 'active').length})</span>
            </Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      </Modal>

      <ShareLinkModal
        isOpen={isLinkModalOpen}
        file={file}
        linkShares={linkShares}
        onClose={() => setIsLinkModalOpen(false)}
        onLinksChanged={loadShares}
      />
    </>
  );
}
