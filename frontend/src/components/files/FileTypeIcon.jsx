import {
  File,
  FileSpreadsheet,
  FileText,
  Image,
  Presentation,
} from 'lucide-react';

const PREVIEWABLE_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export function isPreviewableFile(file) {
  return Boolean(file?.mimeType && PREVIEWABLE_MIMES.has(file.mimeType.toLowerCase()));
}

export function FileTypeIcon({ extension = '', mimeType = '', className = 'h-5 w-5' }) {
  const ext = extension.toLowerCase();
  const mime = mimeType.toLowerCase();

  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
        <Image className={className} aria-hidden="true" />
      </span>
    );
  }

  if (['xls', 'xlsx'].includes(ext) || mime.includes('spreadsheet') || mime.includes('excel')) {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-green-50 text-green-600">
        <FileSpreadsheet className={className} aria-hidden="true" />
      </span>
    );
  }

  if (['ppt', 'pptx'].includes(ext) || mime.includes('presentation') || mime.includes('powerpoint')) {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
        <Presentation className={className} aria-hidden="true" />
      </span>
    );
  }

  if (['pdf', 'txt', 'doc', 'docx'].includes(ext) || mime === 'application/pdf') {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
        <FileText className={className} aria-hidden="true" />
      </span>
    );
  }

  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
      <File className={className} aria-hidden="true" />
    </span>
  );
}
