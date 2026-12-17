export function Card({ children, className = '', padding = 'p-5' }) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white shadow-xs ${padding} ${className}`}
    >
      {children}
    </div>
  );
}
