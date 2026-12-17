import {
  Files,
  FolderKanban,
  LayoutDashboard,
  Send,
  Share2,
  Trash2,
  UserCircle,
} from 'lucide-react';

export const DASHBOARD_NAV_ITEMS = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'My Files', to: '/files', icon: Files },
  { label: 'My Folders', to: '/folders', icon: FolderKanban },
  { label: 'Shared With Me', to: '/shared-with-me', icon: Share2 },
  { label: 'Shared By Me', to: '/shared-by-me', icon: Send },
  { label: 'Trash', to: '/trash', icon: Trash2 },
  { label: 'Profile', to: '/profile', icon: UserCircle },
];
