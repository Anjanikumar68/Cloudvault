import { useCallback, useEffect, useState } from 'react';
import { HardDrive, LogOut, X } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getDashboardStats } from '../../services/folderService';
import { formatBytes } from '../../utils/formatters';
import { DASHBOARD_NAV_ITEMS } from '../../utils/navigation';
import { BrandLogo } from '../common/BrandLogo';

const DEFAULT_STORAGE_LIMIT_BYTES = 15 * 1024 * 1024 * 1024;

function SidebarContent({ onNavigate }) {
  const navigate = useNavigate();
  const { currentUser, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [storageUsedBytes, setStorageUsedBytes] = useState(currentUser?.storageUsedBytes ?? 0);

  const storageLimitBytes = currentUser?.storageLimitBytes ?? DEFAULT_STORAGE_LIMIT_BYTES;

  const refreshStorage = useCallback(() => {
    getDashboardStats()
      .then((res) => {
        if (typeof res?.data?.totalStorageUsed === 'number') {
          setStorageUsedBytes(res.data.totalStorageUsed);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshStorage();
    window.addEventListener('cloudvault:data-changed', refreshStorage);
    return () => window.removeEventListener('cloudvault:data-changed', refreshStorage);
  }, [refreshStorage]);
  const usagePercent = Math.min(
    100,
    Math.round((storageUsedBytes / storageLimitBytes) * 100)
  );

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      onNavigate?.();
      navigate('/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="flex h-full flex-col justify-between bg-white px-4 py-5">
      <div>
        <div className="px-2">
          <Link to="/dashboard" onClick={onNavigate} className="inline-flex rounded-lg focus-visible:outline-2 focus-visible:outline-blue-600">
            <BrandLogo />
          </Link>
        </div>

        <nav aria-label="Primary navigation" className="mt-7 space-y-1">
          {DASHBOARD_NAV_ITEMS.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              Storage
            </span>
            <span>{usagePercent}%</span>
          </div>
          <div
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-valuenow={usagePercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Cloud storage usage"
          >
            <div
              className="h-full rounded-full bg-blue-600"
              style={{ width: `${usagePercent}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {formatBytes(storageUsedBytes)} of {formatBytes(storageLimitBytes)} used
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>{isLoggingOut ? 'Signing out...' : 'Sign out'}</span>
        </button>
      </div>
    </div>
  );
}

export function Sidebar({ isOpen, onClose }) {
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onClose}
            aria-hidden="true"
          />
          <div
            id="mobile-sidebar"
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-end border-b border-slate-100 px-4 py-2">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <SidebarContent onNavigate={onClose} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
