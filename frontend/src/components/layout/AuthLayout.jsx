import { Link, Outlet } from 'react-router-dom';
import { BrandLogo } from '../common/BrandLogo';

export function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link
            to="/dashboard"
            className="inline-flex rounded-lg focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <BrandLogo size="lg" />
          </Link>
        </div>

        <main className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
