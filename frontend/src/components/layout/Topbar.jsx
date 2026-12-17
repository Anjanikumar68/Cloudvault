import { useState } from 'react';
import { Menu, Search, Upload } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/Button';

export function Topbar({ isSidebarOpen, onOpenSidebar }) {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [searchInput, setSearchInput] = useState('');

  const displayName = currentUser?.name || 'CloudVault User';
  const roleLabel = currentUser?.role === 'admin' ? 'Admin' : 'Workspace Member';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const trimmed = searchInput.trim();
    navigate(trimmed ? `/files?search=${encodeURIComponent(trimmed)}` : '/files');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex flex-1 items-center gap-3">
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Open navigation menu"
            aria-expanded={isSidebarOpen}
            aria-controls="mobile-sidebar"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 lg:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <search className="w-full max-w-md">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <label htmlFor="global-file-search" className="sr-only">
                Search files and folders
              </label>
              <Search
                className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="global-file-search"
                name="q"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search files by name..."
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus-visible:outline-2 focus-visible:outline-blue-600"
              />
            </form>
          </search>
        </div>

        <div className="flex items-center gap-3">
          <Button size="sm" onClick={() => navigate('/files?upload=1')}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Upload</span>
          </Button>

          <Link
            to="/profile"
            className="flex items-center gap-2.5 rounded-lg p-1 pr-2 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
              {initials}
            </span>
            <span className="hidden text-left text-xs md:block">
              <span className="block font-semibold text-slate-900">{displayName}</span>
              <span className="block text-slate-500">{roleLabel}</span>
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
