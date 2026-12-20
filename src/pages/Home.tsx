import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowRight, faBookmark, faGamepad, faLayerGroup, faMagnifyingGlass, faShareNodes,
} from '@fortawesome/free-solid-svg-icons';
import { Button } from '../components/Button';
import { GameDetailsModal } from '../components/GameDetailsModal';
import { useAuth } from '../hooks/useAuth';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useSEO } from '../hooks/useSEO';
import { isSupabaseConfigured } from '../services/supabase';
import { coverImageUrl } from '../utils/coverImageUrl';
import { getUpcomingGames, getRegionName, type BulkGameResult } from '../services/thegamesdb';
import './Home.css';

const demo = !isSupabaseConfigured();
const releaseDate = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

export function Home() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const [demoError, setDemoError] = useState(false);

  useSEO({
    title: 'My Switch Library - Track Your Nintendo Switch Game Collection',
    description: 'Track, organize, and share your Nintendo Switch and Switch 2 game collection. Search games, add physical and digital titles, and manage your library with ease.',
    url: 'https://myswitchlibrary.com/',
  });

  const startDemo = async () => {
    if (!demo || !isOnline) return;
    try {
      await login();
      navigate('/library');
    } catch {
      setDemoError(true);
    }
  };

  return (
    <div className="home">
      <section className="home-hero">
        <div>
          <p className="eyebrow">
            <FontAwesomeIcon icon={faBookmark} aria-hidden="true" /> My Switch Library
          </p>
          <h1>Your games.<br /><span>One library.</span></h1>
          <p className="home-intro">
            Keep your Nintendo Switch and Switch 2 collection together. Track what you own,
            build a wishlist and see what your friends are playing.
          </p>
          <div className="home-actions">
            {isLoading ? (
              <p role="status">Checking your session…</p>
            ) : isAuthenticated ? (
              <>
                <Link to="/library" className="btn btn-primary btn-lg">
                  Go to my library <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
                </Link>
                {isOnline && <Link to="/search" className="btn btn-secondary btn-lg">Find games</Link>}
              </>
            ) : isOnline ? (
              <>
                {demo ? (
                  <Button size="lg" icon={<FontAwesomeIcon icon={faGamepad} />} onClick={startDemo}>
                    Try the demo
                  </Button>
                ) : (
                  <Link to="/auth?mode=signup" className="btn btn-primary btn-lg">
                    Get started <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
                  </Link>
                )}
                <Link to="/auth" className="btn btn-secondary btn-lg">Sign in</Link>
              </>
            ) : (
              <p role="status">Connect to the internet to get started.</p>
            )}
          </div>
          {demoError && <p role="alert">Couldn’t start the demo. Allow browser storage and try again.</p>}
          {demo && !isAuthenticated && isOnline && (
            <p className="home-demo-note">No account needed. Demo games stay in this browser.</p>
          )}
        </div>
        <GameCases />
      </section>

      <section className="home-features" aria-label="Library features">
        <div>
          <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
          <h2>Fill your shelves</h2>
          <p>Search TheGamesDB for cover art and details, or add a game by hand. Log purchases, condition and personal notes.</p>
        </div>
        <div>
          <FontAwesomeIcon icon={faLayerGroup} aria-hidden="true" />
          <h2>Keep track of every copy</h2>
          <p>Filter physical and digital games, mark what you’ve beaten and track loans and sales in grid, list or compact view.</p>
        </div>
        <div>
          <FontAwesomeIcon icon={faShareNodes} aria-hidden="true" />
          <h2>Compare collections</h2>
          <p>Share a link, follow friends and find games you have in common. A cloud account keeps your library in sync across devices.</p>
        </div>
      </section>

      {isOnline && <UpcomingReleases />}
      <p className="home-beta">
        <strong>Public beta</strong> Features may change and game data is still syncing.
      </p>
    </div>
  );
}

function UpcomingReleases() {
  const { isAuthenticated } = useAuth();
  const [games, setGames] = useState<BulkGameResult[] | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [viewingGameId, setViewingGameId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    getUpcomingGames(60, undefined, 1, 6)
      .then(result => {
        if (active) setGames(result.games.map(game => ({ ...game, coverUrl: coverImageUrl(game.coverUrl) })));
      })
      .catch(() => { if (active) setGames('error'); });
    return () => { active = false; };
  }, [attempt]);

  return (
    <section className="home-releases">
      <div className="home-release-heading">
        <h2>Upcoming releases</h2>
        <Link to={isAuthenticated ? '/calendar' : '/auth?next=calendar'}>
          {isAuthenticated ? 'Full calendar' : 'Sign in for full calendar'} <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
        </Link>
      </div>
      {!games ? (
        <p role="status">Loading upcoming games…</p>
      ) : games === 'error' || games.length === 0 ? (
        <div className="home-release-empty">
          <p role="status">{games === 'error' ? 'Could not load upcoming releases.' : 'No releases available for the next 60 days.'}</p>
          <Button variant="secondary" onClick={() => {
            setGames(null);
            setAttempt(previous => previous + 1);
          }}>Try again</Button>
        </div>
      ) : (
        <ul className="home-release-list">
          {games.map(game => (
            <li key={game.id}>
              <button type="button" onClick={() => setViewingGameId(game.id)} aria-haspopup="dialog">
                <span className="home-release-cover" aria-hidden="true">
                  <FontAwesomeIcon icon={faGamepad} />
                  {game.coverUrl && (
                    <img src={game.coverUrl} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true; }} />
                  )}
                </span>
                <span>
                  <span className="home-release-date">
                    {game.releaseDate && !Number.isNaN(Date.parse(game.releaseDate))
                      ? releaseDate.format(new Date(game.releaseDate)) : 'TBA'}
                  </span>
                  <strong>{game.title}</strong>
                  {game.platform === 'Nintendo Switch 2' ? 'Switch 2' : 'Switch'}
                  {game.region_id !== undefined && ` · ${getRegionName(game.region_id)}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {viewingGameId !== null && (
        <GameDetailsModal gameId={viewingGameId} onClose={() => setViewingGameId(null)} />
      )}
    </section>
  );
}

function GameCases() {
  return (
    <svg className="home-art" viewBox="0 0 560 420" aria-hidden="true" role="img">
      <defs>
        <pattern id="home-dots" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="6" cy="6" r="1.75" fill="currentColor" />
        </pattern>
        <pattern id="home-race" width="28" height="28" patternUnits="userSpaceOnUse">
          <path fill="#211e38" d="M0 0h14v14H0zm14 14h14v14H14z" />
        </pattern>
        <path id="home-spark" d="M0-19Q2-2 17 0Q2 2 0 19Q-2 2-17 0Q-2-2 0-19Z" />
        <g id="home-case">
          <rect x="-12" y="-5" width="186" height="293" rx="9" fill="#202338" />
          <rect x="-8" y="-8" width="182" height="292" rx="8" fill="#d4d8e0" stroke="#202338" strokeWidth="3" />
          <path d="M-4 280V0Q-4-4 0-4H168" stroke="#fff" strokeWidth="3" fill="none" />
        </g>
        <g id="home-brand">
          <path d="M0 0h33v34H0z" fill="#ec153c" />
          <path fill="#fff" d="M7 8h4v18H7zm6 0h4v18h-4zm5 2 4-1 5 16-4 1z" />
          <path d="M1 0v276" stroke="#17122c" strokeOpacity=".25" strokeWidth="2" />
        </g>
        <linearGradient id="home-sky" x2="0" y2="1">
          <stop stopColor="#31c7d1" /><stop offset=".64" stopColor="#ffebaa" />
        </linearGradient>
      </defs>

      <circle cx="280" cy="206" r="195" fill="url(#home-dots)" opacity=".33" />
      <use href="#home-spark" x="118" y="56" fill="var(--primary)" />
      <use href="#home-spark" x="433" y="48" fill="currentColor" />
      <path d="M30 82h28M44 68v28M495 385h22m-11-11v22" stroke="currentColor" strokeWidth="6" />
      <circle cx="534" cy="82" r="7" fill="#ffb51b" />
      <circle cx="47" cy="360" r="8" fill="#33cacf" />

      <g className="home-art-case" transform="translate(61 93) rotate(-14 83 138)">
        <use href="#home-case" />
        <path fill="#292058" d="M0 0h166v276H0z" />
        <path d="M0 178 166 70v206H0z" fill="#5941a5" />
        <circle cx="80" cy="171" r="56" fill="#f785b7" />
        <path fill="#ffba78" d="M32 142a56 56 0 0 1 95-2l-85 55a56 56 0 0 1-10-53" />
        <ellipse cx="80" cy="171" rx="83" ry="15" transform="rotate(-31 80 171)" stroke="#fff7cc" strokeWidth="6" fill="none" />
        <path d="M0 253 53 220l45 19 68-41v78H0z" fill="#331f6d" />
        <path d="m0 237 64 22 25-7 77 21v3H0z" fill="#1e1949" />
        <g fill="#fff7cc">
          <use href="#home-spark" transform="translate(22 114) scale(.6)" />
          <use href="#home-spark" transform="translate(104 24) scale(.5)" />
          <circle cx="45" cy="98" r="3" /><circle cx="63" cy="26" r="2" />
          <text x="10" y="77" fontSize="34" textLength="109" lengthAdjust="spacingAndGlyphs">ORBIT</text>
        </g>
        <use href="#home-brand" />
      </g>

      <g className="home-art-case" transform="translate(342 91) rotate(14 83 138)">
        <use href="#home-case" />
        <path fill="#ffca39" d="M0 0h166v276H0z" />
        <path fill="url(#home-race)" d="M0 0h166v28H0z" />
        <path fill="#eb3d28" d="M0 186 166 84v53L0 221z" />
        <path fill="#fff8e6" d="m0 180 166-78v8L0 184z" />
        <path fill="#211e38" d="m0 158 166-20v138H0z" />
        <path fill="#fe6f29" d="m78 149 88 44v23zM59 151 37 276H0z" />
        <g transform="translate(56 159)">
          <path d="M0 15 18 0h47l16 15 12 4v30H-6V20Z" fill="#fff8e6" />
          <path d="M11 14 22 4h39l11 10zm-13 12h91v14H-2zM0 49h15v9H0zm71 0h16v9H71z" fill="#211e38" />
          <path d="M4 30h20v6H4zm61 0h20v6H65z" fill="#fe4f24" />
        </g>
        <text x="46" y="83" fill="#211e38" fontSize="32" textLength="110" lengthAdjust="spacingAndGlyphs" fontStyle="italic">RALLY</text>
        <use href="#home-brand" />
      </g>

      <g className="home-art-case" transform="translate(191 40) rotate(-3 83 138) scale(1.12)">
        <use href="#home-case" />
        <path fill="url(#home-sky)" d="M0 0h166v276H0z" />
        <circle cx="82" cy="148" r="52" fill="#ff6a43" />
        <path d="M16 123h45m-7 10H0m166 9h-53m53-13h-24" stroke="#fff5cd" strokeWidth="4" />
        <path fill="#09889b" d="m0 139 23 7 32 36H0zm166-25-23 10-23 42-28 18h74z" />
        <path fill="#123550" d="m0 123 17 7 12 33 18 8 10 14H0zm166 8-14 22-14 1-19 30h47z" />
        <path fill="#0e6280" d="M0 181h166v95H0z" />
        <path fill="#23c8bf" d="M0 181h166l-123 18 92-1L0 231zm166 45L0 260v-11l166-35z" />
        <path fill="#102f4a" d="m0 237 166-15v54H0z" />
        <path fill="#ffbc61" d="M74 181h38l-43 9h21l-69 8zm16 30 36-2-67 15z" />
        <path fill="#fff8e6" d="M84 140v47H61zm4 7v40h22z" />
        <path fill="#16344c" d="M58 190h54l-8 8H68z" />
        <g fill="#102f4a" textAnchor="middle">
          <text x="83" y="73" fontSize="42" letterSpacing="-2">TIDAL</text>
          <text x="85" y="93" fontSize="18" letterSpacing="6">ISLES</text>
        </g>
        <use href="#home-spark" transform="translate(118 109) scale(.6)" fill="#fff8e6" />
        <use href="#home-spark" transform="translate(143 22) scale(.45)" fill="#fff8e6" />
        <path d="M58 253h50m-40 6h30" stroke="#23c8bf" strokeWidth="2" />
        <use href="#home-brand" />
      </g>
    </svg>
  );
}
