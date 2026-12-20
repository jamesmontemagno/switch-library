import { Link, useLocation } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendarDays, faChartLine, faLayerGroup, faMagnifyingGlass, faUserGroup } from '@fortawesome/free-solid-svg-icons';
import { useIsAdmin } from '../hooks/useIsAdmin';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import './BottomNavigation.css';

export function BottomNavigation() {
  const { pathname, search } = useLocation();
  const { isAdmin } = useIsAdmin();
  const online = useOnlineStatus();
  const lookup = '/library?lookup=1';
  const current = pathname.startsWith('/game/') ? '/library'
    : !online && pathname + search === lookup ? lookup : pathname;
  const links = [
    { to: '/library', label: 'Library', icon: faLayerGroup },
    { to: online ? '/search' : lookup, label: online ? 'Search' : 'Look up', icon: faMagnifyingGlass },
    { to: '/friends', label: 'Friends', icon: faUserGroup },
    ...(online ? [{ to: '/calendar', label: 'Upcoming', icon: faCalendarDays }] : []),
    ...(online && isAdmin ? [{ to: '/admin', label: 'Admin', icon: faChartLine }] : []),
  ];

  return (
    <nav className="bottom-navigation" aria-label="Main">
      <ul>
        {links.map(({ to, label, icon }) => (
          <li key={to}>
            <Link to={to} aria-current={current === to ? 'page' : undefined}>
              <FontAwesomeIcon icon={icon} />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
