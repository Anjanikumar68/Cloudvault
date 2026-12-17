export function UploadProgress({ progress, fileCount }) {
  const clamped = Math.min(100, Math.max(0, progress));

  return (
    <div className="rounded-lg border border-blue-100 bg-blue-50/70 p-3.5">
      <div className="flex items-center justify-between text-xs font-medium text-blue-800">
        <span>
          Uploading {fileCount} {fileCount === 1 ? 'file' : 'files'}...
        </span>
        <span>{clamped}%</span>
      </div>
      <div
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-blue-100"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="File upload progress"
      >
        <div
          className="h-full rounded-full bg-blue-600 transition-all duration-150"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
