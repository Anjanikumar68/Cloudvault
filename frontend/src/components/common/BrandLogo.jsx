import { Cloud } from 'lucide-react';

export function BrandLogo({ size = 'md' }) {
  const iconBoxSize = size === 'lg' ? 'h-10 w-10' : 'h-9 w-9';
  const iconSize = size === 'lg' ? 'h-5 w-5' : 'h-5 w-5';
  const textSize = size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5">
      <span
        className={`inline-flex ${iconBoxSize} items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs`}
      >
        <Cloud className={iconSize} aria-hidden="true" />
      </span>
      <span className={`${textSize} font-bold tracking-tight text-slate-900`}>CloudVault</span>
    </div>
  );
}
