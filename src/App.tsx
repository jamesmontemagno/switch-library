import { useLayoutEffect } from 'react';
import { BrowserRouter, Link, Navigate, Outlet, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdminRoute } from './components/AdminRoute';
import { Home } from './pages/Home';
import { Auth } from './pages/Auth';
import { Library } from './pages/Library';
import { Search } from './pages/Search';
import { Friends } from './pages/Friends';
import { GameDetails } from './pages/GameDetails';
import { SharedLibrary } from './pages/SharedLibrary';
import { Compare } from './pages/Compare';
import { Settings } from './pages/Settings';
import { AdminDashboard } from './pages/AdminDashboard';
import { ReleaseCalendar } from './pages/ReleaseCalendar';
import { NotFound } from './pages/NotFound';
import { usePreferences } from './hooks/usePreferences';
import { useAuth } from './hooks/useAuth';
import { useOnlineStatus } from './hooks/useOnlineStatus';

// Get base path from Vite config
const basePath = import.meta.env.BASE_URL || '/';

function StartPage() {
  const online = useOnlineStatus();
  const { isAuthenticated } = useAuth();
  return !online && isAuthenticated ? <Navigate to="/library?lookup=1" replace /> : <Home />;
}

function OnlineRoute() {
  const online = useOnlineStatus();
  const { isAuthenticated } = useAuth();
  if (online) return <Outlet />;
  return (
    <section className="offline-page">
      <h1>This page needs a connection</h1>
      <p>It will reopen automatically when you’re online.</p>
      {isAuthenticated ? (
        <Link className="btn btn-primary" to="/library?lookup=1">Check my saved games</Link>
      ) : (
        <Link to="/">Back home</Link>
      )}
    </section>
  );
}

function AppContent() {
  const { theme } = usePreferences();
  useLayoutEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      document.documentElement.dataset.theme = theme === 'system' ? (system.matches ? 'dark' : 'light') : theme;
    };
    applyTheme();
    if (theme !== 'system') return;
    system.addEventListener('change', applyTheme);
    return () => system.removeEventListener('change', applyTheme);
  }, [theme]);

  return (
    <>
      <BrowserRouter basename={basePath}>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<StartPage />} />
            <Route element={<ProtectedRoute><Outlet /></ProtectedRoute>}>
              <Route path="library" element={<Library />} />
              <Route path="friends" element={<Friends />} />
              <Route path="settings" element={<Settings />} />
              <Route path="game/:id" element={<GameDetails />} />
              <Route element={<OnlineRoute />}>
                <Route path="search" element={<Search />} />
                <Route path="calendar" element={<ReleaseCalendar />} />
              </Route>
            </Route>
            <Route element={<OnlineRoute />}>
              <Route path="auth" element={<Auth />} />
              <Route path="shared/:shareId" element={<SharedLibrary />} />
              <Route path="compare/:shareId1/:shareId2" element={<Compare />} />
              <Route path="admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster
        position="bottom-right"
        toastOptions={{
          // Default options
          duration: 4000,
          style: {
            background: 'var(--card-bg)',
            color: 'var(--text-primary)',
            borderRadius: 'var(--radius)',
            marginBottom: 'var(--bottom-inset)',
            padding: '16px',
            fontSize: '14px',
            maxWidth: '400px',
          },
          // Success
          success: {
            iconTheme: {
              primary: 'var(--success-text)',
              secondary: 'var(--card-bg)',
            },
          },
          // Error
          error: {
            iconTheme: {
              primary: 'var(--error-text)',
              secondary: 'var(--card-bg)',
            },
          },
        }}
      />
    </>
  );
}

function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
