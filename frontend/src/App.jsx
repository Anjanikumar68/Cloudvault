import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { PublicOnlyRoute } from './components/auth/PublicOnlyRoute';
import { AppLayout } from './components/layout/AppLayout';
import { AuthLayout } from './components/layout/AuthLayout';
import { AuthProvider } from './context/AuthContext';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { MyFilesPage } from './pages/dashboard/MyFilesPage';
import { MyFoldersPage } from './pages/dashboard/MyFoldersPage';
import { ProfilePage } from './pages/dashboard/ProfilePage';
import { SharedByMePage } from './pages/dashboard/SharedByMePage';
import { SharedWithMePage } from './pages/dashboard/SharedWithMePage';
import { TrashPage } from './pages/dashboard/TrashPage';
import { PublicSharedFilePage } from './pages/public/PublicSharedFilePage';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/share/:token" element={<PublicSharedFilePage />} />

          <Route element={<PublicOnlyRoute />}>
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/files" element={<MyFilesPage />} />
              <Route path="/folders" element={<MyFoldersPage />} />
              <Route path="/shared-with-me" element={<SharedWithMePage />} />
              <Route path="/shared-by-me" element={<SharedByMePage />} />
              <Route path="/shared" element={<Navigate to="/shared-with-me" replace />} />
              <Route path="/trash" element={<TrashPage />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
