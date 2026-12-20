import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGamepad, faHouse, faLayerGroup } from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../hooks/useAuth';
import { useSEO } from '../hooks/useSEO';
import './NotFound.css';

export function NotFound() {
  const { isAuthenticated } = useAuth();
  useSEO({
    title: 'Page not found - My Switch Library',
    description: 'The page you are looking for does not exist',
    noindex: true,
  });
  
  return (
    <div className="not-found">
      <div className="not-found-code" aria-hidden="true">
        4<FontAwesomeIcon icon={faGamepad} />4
      </div>
      <h1><span className="sr-only">404: </span>Page not found</h1>
      <p>That page may have moved. Check the link or pick up where you left off.</p>
      <div className="not-found-actions">
        {isAuthenticated && (
          <Link to="/library" className="btn btn-primary">
            <FontAwesomeIcon icon={faLayerGroup} aria-hidden="true" /> My library
          </Link>
        )}
        <Link to="/" className={`btn ${isAuthenticated ? 'btn-secondary' : 'btn-primary'}`}>
          <FontAwesomeIcon icon={faHouse} aria-hidden="true" /> Back home
        </Link>
      </div>
    </div>
  );
}
