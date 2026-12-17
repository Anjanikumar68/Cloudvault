export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

export function formatDate(dateInput) {
  if (!dateInput) return '—';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export const PLACEHOLDER_FILES = [
  {
    id: 'file-1',
    name: 'CloudVault_Architecture_Spec.pdf',
    type: 'PDF Document',
    folder: 'Engineering Docs',
    sizeBytes: 2457600,
    modifiedAt: 'Today, 10:24 AM',
    status: 'Private',
  },
  {
    id: 'file-2',
    name: 'Q4_Infrastructure_Budget.xlsx',
    type: 'Spreadsheet',
    folder: 'Finance',
    sizeBytes: 942080,
    modifiedAt: 'Yesterday',
    status: 'Shared',
  },
  {
    id: 'file-3',
    name: 'Brand_Guidelines_v2.fig',
    type: 'Design File',
    folder: 'Design Assets',
    sizeBytes: 18454937,
    modifiedAt: 'Dec 5, 2026',
    status: 'Shared',
  },
  {
    id: 'file-4',
    name: 'API_Gateway_Checklist.md',
    type: 'Markdown',
    folder: 'Engineering Docs',
    sizeBytes: 49152,
    modifiedAt: 'Dec 3, 2026',
    status: 'Private',
  },
  {
    id: 'file-5',
    name: 'Product_Launch_Preview.png',
    type: 'Image',
    folder: 'Media',
    sizeBytes: 4299161,
    modifiedAt: 'Dec 1, 2026',
    status: 'Private',
  },
];

export const PLACEHOLDER_FOLDERS = [
  {
    id: 'folder-1',
    name: 'Engineering Docs',
    fileCount: 18,
    sizeBytes: 42800000,
    updatedAt: 'Today',
  },
  {
    id: 'folder-2',
    name: 'Design Assets',
    fileCount: 34,
    sizeBytes: 312000000,
    updatedAt: 'Yesterday',
  },
  {
    id: 'folder-3',
    name: 'Finance',
    fileCount: 11,
    sizeBytes: 14500000,
    updatedAt: 'Dec 5, 2026',
  },
  {
    id: 'folder-4',
    name: 'Media',
    fileCount: 27,
    sizeBytes: 864000000,
    updatedAt: 'Dec 2, 2026',
  },
];

export const PLACEHOLDER_SHARED_FILES = [
  {
    id: 'shared-1',
    name: 'Q4_Infrastructure_Budget.xlsx',
    type: 'Spreadsheet',
    folder: 'Finance',
    sizeBytes: 942080,
    modifiedAt: 'Yesterday',
    status: 'Can edit',
    sharedWith: '4 team members',
  },
  {
    id: 'shared-2',
    name: 'Brand_Guidelines_v2.fig',
    type: 'Design File',
    folder: 'Design Assets',
    sizeBytes: 18454937,
    modifiedAt: 'Dec 5, 2026',
    status: 'View only',
    sharedWith: 'Link enabled',
  },
];

export const PLACEHOLDER_TRASH_ITEMS = [
  {
    id: 'trash-1',
    name: 'Old_Staging_Backup_2025.zip',
    type: 'Archive',
    folder: 'Backups',
    sizeBytes: 128974848,
    modifiedAt: 'Deleted 4 days ago',
    status: 'Expires in 26d',
  },
  {
    id: 'trash-2',
    name: 'Draft_Landing_Copy.docx',
    type: 'Document',
    folder: 'Marketing',
    sizeBytes: 319488,
    modifiedAt: 'Deleted 9 days ago',
    status: 'Expires in 21d',
  },
];
