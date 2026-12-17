import { Loader2 } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';

export function SessionLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 px-4 text-slate-600"
    >
      <BrandLogo size="lg" />
      <div className="flex items-center gap-2 text-sm font-medium">
        <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
        <span>Verifying your session...</span>
      </div>
    </div>
  );
}
