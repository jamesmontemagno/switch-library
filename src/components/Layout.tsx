import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { UpdateAvailableBanner } from './UpdateAvailableBanner';
import { NetworkStatus } from './NetworkStatus';
import { useAuth } from '../hooks/useAuth';
import './Layout.css';

export function Layout() {
  const { user } = useAuth();

  return (
    <div className="layout">
      <a className="skip-main" href="#main">Skip to main content</a>
      <Header key={user?.id} />
      <NetworkStatus />
      <main className="main" id="main" tabIndex={-1}>
        <Outlet key={user?.id} />
      </main>
      <footer className="footer">
        <div className="footer-content">
          <p>
            &copy; {new Date().getFullYear()} My Switch Library
          </p>
          <p className="footer-links">
            <a href="https://www.refractored.com/terms" target="_blank" rel="noopener noreferrer">Terms</a>
            {' · '}
            <a href="https://www.refractored.com/about#privacy-policy" target="_blank" rel="noopener noreferrer">Privacy</a>
            {' · '}
            <a href="https://github.com/jamesmontemagno/switch-library/issues" target="_blank" rel="noopener noreferrer">Feedback</a>
          </p>
          <p className="footer-attribution">
            Game data synced from{' '}
            <a href="https://thegamesdb.net" target="_blank" rel="noopener noreferrer">TheGamesDB.net</a>
          </p>
          {import.meta.env.VITE_APP_VERSION && (
            <p className="footer-version">
              Version {import.meta.env.VITE_APP_VERSION}
            </p>
          )}
        </div>
      </footer>
      <UpdateAvailableBanner />
    </div>
  );
}
