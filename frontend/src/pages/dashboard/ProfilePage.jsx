import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  ShieldCheck,
  UserCircle,
} from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { getDashboardStats } from '../../services/folderService';
import { formatBytes, formatDate } from '../../utils/formatters';

const DEFAULT_STORAGE_LIMIT_BYTES = 15 * 1024 * 1024 * 1024;

export function ProfilePage() {
  useDocumentTitle('Profile');
  const { currentUser, updateProfile, changePassword } = useAuth();

  const displayName = currentUser?.name || 'CloudVault User';
  const email = currentUser?.email || '';
  const roleLabel = currentUser?.role === 'admin' ? 'Administrator' : 'Standard User';
  const storageLimitBytes = currentUser?.storageLimitBytes ?? DEFAULT_STORAGE_LIMIT_BYTES;

  const [storageUsedBytes, setStorageUsedBytes] = useState(currentUser?.storageUsedBytes ?? 0);

  // Profile form state
  const [nameInput, setNameInput] = useState(displayName);
  const [profileFieldError, setProfileFieldError] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Password form state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordFieldErrors, setPasswordFieldErrors] = useState({});
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  useEffect(() => {
    setNameInput(currentUser?.name || '');
  }, [currentUser?.name]);

  useEffect(() => {
    let active = true;
    getDashboardStats()
      .then((res) => {
        if (active && typeof res?.data?.totalStorageUsed === 'number') {
          setStorageUsedBytes(res.data.totalStorageUsed);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    const trimmedName = nameInput.trim();

    setProfileError('');
    setProfileSuccess('');

    if (!trimmedName) {
      setProfileFieldError('Full name is required.');
      return;
    }
    if (trimmedName.length < 2) {
      setProfileFieldError('Name must be at least 2 characters.');
      return;
    }
    if (trimmedName.length > 80) {
      setProfileFieldError('Name must not exceed 80 characters.');
      return;
    }

    setProfileFieldError('');
    setIsSavingProfile(true);

    try {
      const response = await updateProfile({ name: trimmedName });
      setProfileSuccess(response?.message || 'Profile updated successfully.');
    } catch (err) {
      setProfileError(err.message || 'Unable to update profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handlePasswordChange = (event) => {
    const { name, value } = event.target;
    setPasswordForm((prev) => ({ ...prev, [name]: value }));
    if (passwordFieldErrors[name]) {
      setPasswordFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (passwordError) setPasswordError('');
    if (passwordSuccess) setPasswordSuccess('');
  };

  const validatePasswordForm = () => {
    const errors = {};
    const { currentPassword, newPassword, confirmPassword } = passwordForm;

    if (!currentPassword) {
      errors.currentPassword = 'Current password is required.';
    }

    if (!newPassword) {
      errors.newPassword = 'New password is required.';
    } else if (newPassword.length < 8) {
      errors.newPassword = 'New password must be at least 8 characters.';
    } else if (newPassword.length > 128) {
      errors.newPassword = 'New password must not exceed 128 characters.';
    } else if (currentPassword && newPassword === currentPassword) {
      errors.newPassword = 'New password must be different from your current password.';
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Please confirm your new password.';
    } else if (confirmPassword !== newPassword) {
      errors.confirmPassword = 'New passwords do not match.';
    }

    setPasswordFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!validatePasswordForm()) return;

    setIsSavingPassword(true);
    try {
      const response = await changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
        confirmPassword: passwordForm.confirmPassword,
      });
      setPasswordForm({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      });
      setPasswordSuccess(response?.message || 'Password updated successfully.');
    } catch (err) {
      setPasswordError(err.message || 'Unable to change password.');
    } finally {
      setIsSavingPassword(false);
    }
  };

  const isNameUnchanged = nameInput.trim() === (currentUser?.name || '').trim();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile & Security"
        description="Manage your account details, password, and storage quota."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                <UserCircle className="h-8 w-8" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-lg font-semibold text-slate-900">{displayName}</h2>
                  <StatusBadge tone="blue">{roleLabel}</StatusBadge>
                </div>
                <p className="truncate text-sm text-slate-500">{email}</p>
              </div>
            </div>

            {profileError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {profileError}
              </div>
            )}

            {profileSuccess && (
              <div
                role="status"
                className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{profileSuccess}</span>
              </div>
            )}

            <form onSubmit={handleProfileSubmit} noValidate className="mt-5 grid gap-4 sm:grid-cols-2">
              <Input
                id="profile-name"
                name="name"
                label="Full name"
                value={nameInput}
                onChange={(event) => {
                  setNameInput(event.target.value);
                  if (profileFieldError) setProfileFieldError('');
                  if (profileError) setProfileError('');
                  if (profileSuccess) setProfileSuccess('');
                }}
                error={profileFieldError}
                autoComplete="name"
                maxLength={80}
                required
              />
              <Input
                id="profile-email"
                name="email"
                type="email"
                label="Email address"
                value={email}
                autoComplete="email"
                helperText="Email address cannot be changed."
                readOnly
                disabled
              />
              <div className="sm:col-span-2">
                <Button
                  type="submit"
                  disabled={isSavingProfile || isNameUnchanged}
                >
                  {isSavingProfile ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    'Save Changes'
                  )}
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
                <p className="text-xs text-slate-500">
                  Use a strong password of at least 8 characters.
                </p>
              </div>
            </div>

            {passwordError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {passwordError}
              </div>
            )}

            {passwordSuccess && (
              <div
                role="status"
                className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{passwordSuccess}</span>
              </div>
            )}

            <form onSubmit={handlePasswordSubmit} noValidate className="mt-5 space-y-4">
              <Input
                id="profile-current-password"
                name="currentPassword"
                type="password"
                label="Current password"
                placeholder="Enter current password"
                value={passwordForm.currentPassword}
                onChange={handlePasswordChange}
                error={passwordFieldErrors.currentPassword}
                autoComplete="current-password"
                required
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  id="profile-new-password"
                  name="newPassword"
                  type="password"
                  label="New password"
                  placeholder="Minimum 8 characters"
                  value={passwordForm.newPassword}
                  onChange={handlePasswordChange}
                  error={passwordFieldErrors.newPassword}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
                <Input
                  id="profile-confirm-password"
                  name="confirmPassword"
                  type="password"
                  label="Confirm new password"
                  placeholder="Re-enter new password"
                  value={passwordForm.confirmPassword}
                  onChange={handlePasswordChange}
                  error={passwordFieldErrors.confirmPassword}
                  autoComplete="new-password"
                  required
                />
              </div>

              <div>
                <Button type="submit" variant="secondary" disabled={isSavingPassword}>
                  {isSavingPassword ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Updating password...</span>
                    </>
                  ) : (
                    'Update Password'
                  )}
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <Card className="h-fit space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Workspace Summary</h2>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Account Status</dt>
              <dd className="font-medium text-slate-900">
                {currentUser?.isActive === false ? 'Inactive' : 'Active'}
              </dd>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Role</dt>
              <dd className="font-medium text-slate-900">{roleLabel}</dd>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Storage Used</dt>
              <dd className="font-medium text-slate-900">{formatBytes(storageUsedBytes)}</dd>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Quota Limit</dt>
              <dd className="font-medium text-slate-900">{formatBytes(storageLimitBytes)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Member Since</dt>
              <dd className="font-medium text-slate-900">{formatDate(currentUser?.createdAt)}</dd>
            </div>
          </dl>
        </Card>
      </div>
    </div>
  );
}
