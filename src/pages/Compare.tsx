import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUpRightFromSquare, faChartColumn } from '@fortawesome/free-solid-svg-icons';
import { useSEO } from '../hooks/useSEO';
import type { GameEntry } from '../types';
import { loadSharedGames, getSharedUserProfile } from '../services/database';
import { normalizeGameTitle } from '../utils/gameComparison';
import { coverImageUrl } from '../utils/coverImageUrl';
import { SocialAvatar } from '../components/ShareLibraryModal';
import { GameShelf } from './SharedLibrary';
import './Compare.css';

interface Library {
  shareId: string;
  displayName: string;
  avatarUrl: string;
  games: GameEntry[];
}

type Group = 'common' | 'left' | 'right' | 'stats';

async function readLibrary(shareId: string): Promise<Library | null> {
  const options = { throwOnError: true };
  const [profile, games] = await Promise.all([getSharedUserProfile(shareId), loadSharedGames(shareId, options)]);
  return profile && { ...profile, displayName: profile.displayName || 'Anonymous', shareId, games };
}

function compareEntries(left: GameEntry[], right: GameEntry[]) {
  // Match on either catalog ID or normalized title, retaining every matching edition.
  const index = new Map<string | number, GameEntry[]>();
  function add(key: string | number, game: GameEntry) {
    const group = index.get(key);
    if (group) group.push(game);
    else index.set(key, [game]);
  }
  for (const game of right) {
    if (game.thegamesdbId) add(game.thegamesdbId, game);
    add(normalizeGameTitle(game.title), game);
  }

  const common: { game: GameEntry; matches: GameEntry[] }[] = [];
  const unique: { game: GameEntry }[] = [];
  const matched = new Set<GameEntry>();
  for (const game of left) {
    const byId = game.thegamesdbId ? index.get(game.thegamesdbId) : undefined;
    const byTitle = index.get(normalizeGameTitle(game.title));
    if (!byId && !byTitle) {
      unique.push({ game });
      continue;
    }
    const matches = [...new Set([...(byId ?? []), ...(byTitle ?? [])])];
    for (const other of matches) matched.add(other);
    common.push({ game, matches });
  }
  return { common, left: unique, right: right.filter(game => !matched.has(game)).map(game => ({ game })) };
}

export function Compare() {
  const { shareId1 = '', shareId2 = '' } = useParams();
  return <Comparison key={`${shareId1}:${shareId2}`} first={shareId1} second={shareId2} />;
}

function Comparison({ first, second }: { first: string; second: string }) {
  const [libraries, setLibraries] = useState<[Library, Library] | null>();
  const [group, setGroup] = useState<Group>('common');
  const comparison = useMemo(() => libraries && compareEntries(libraries[0].games, libraries[1].games), [libraries]);

  useSEO({
    title: libraries ? `Compare libraries: ${libraries[0].displayName} vs ${libraries[1].displayName}` : 'Compare libraries',
    description: 'Compare Nintendo Switch libraries side by side. Find games in common and titles unique to each collection.',
  });

  useEffect(() => {
    let current = true;
    Promise.all([readLibrary(first), readLibrary(second)]).then(([a, b]) => {
      if (!current) return;
      if (!a || !b) {
        setLibraries(null);
      } else if (a.displayName === b.displayName) {
        setLibraries([{ ...a, displayName: `${a.displayName} A` }, { ...b, displayName: `${b.displayName} B` }]);
      } else {
        setLibraries([a, b]);
      }
    }).catch(() => { if (current) setLibraries(null); });
    return () => { current = false; };
  }, [first, second]);

  if (libraries === undefined) return <p role="status">Loading libraries…</p>;
  if (!libraries || !comparison) return (
    <div className="social-empty">
      <h1>Comparison unavailable</h1>
      <p role="alert">Both libraries must be shared. Check the links or try again later.</p>
      <Link to="/" className="social-button">Go home</Link>
    </div>
  );
  const [left, right] = libraries;
  const groups = [
    { id: 'common', label: 'In common', total: comparison.common.length },
    { id: 'left', label: `Only ${left.displayName}`, total: comparison.left.length },
    { id: 'right', label: `Only ${right.displayName}`, total: comparison.right.length },
    { id: 'stats', label: 'Stats', total: <FontAwesomeIcon icon={faChartColumn} /> },
  ] as const;

  return (
    <div className="social-page compare-page">
      <header className="social-heading">
        <div>
          <span className="eyebrow">Side by side</span>
          <h1>Compare libraries</h1>
        </div>
      </header>
      <div className="compare-players">
        {libraries.map(({ displayName, shareId, avatarUrl, games }, index) => (
          <Link className="compare-player" key={index} to={`/shared/${shareId}`} aria-label={`View ${displayName}’s library, ${games.length} games`}>
            <SocialAvatar name={displayName} src={avatarUrl} />
            <div>
              <strong>{displayName} <FontAwesomeIcon icon={faArrowUpRightFromSquare} /></strong>
              <span>{games.length} {games.length === 1 ? 'game' : 'games'}</span>
            </div>
            <div className="compare-stack" aria-hidden="true">
              {games.filter(game => game.coverUrl).slice(0, 3).map(game => {
                const cover = coverImageUrl(game.coverUrl);
                return cover && <img key={game.id} src={cover} alt="" onError={event => { event.currentTarget.hidden = true; }} />;
              })}
            </div>
          </Link>
        ))}
      </div>
      <div className="compare-groups" role="group" aria-label="Compare games">
        {groups.map(({ id, label, total }) => (
          <button key={id} aria-pressed={group === id} onClick={() => setGroup(id)}>
            <strong>{total}</strong>
            <span>{label}</span>
          </button>
        ))}
      </div>
      {group === 'stats' ? (
        <ComparisonStats libraries={libraries} />
      ) : (
        <GameShelf entries={comparison[group]} owner={group === 'right' ? right.displayName : left.displayName}
          otherOwner={group === 'common' ? right.displayName : undefined}
          emptyMessage={group === 'common' ? 'No games in common yet' : 'No unique games in this library'} />
      )}
    </div>
  );
}

const metrics: [string, (game: GameEntry) => boolean][] = [
  ['Total games', () => true],
  ['Switch', game => game.platform === 'Nintendo Switch'],
  ['Switch 2', game => game.platform === 'Nintendo Switch 2'],
  ['Physical', game => game.format === 'Physical'],
  ['Digital', game => game.format === 'Digital'],
  ['Completed', game => !!game.completed],
  ['Favorites', game => !!game.isFavorite],
  ['Owned', game => !game.status || game.status === 'Owned'],
  ['Wishlist', game => game.status === 'Wishlist'],
  ['Borrowed', game => game.status === 'Borrowed'],
  ['Lent', game => game.status === 'Lent'],
  ['Sold', game => game.status === 'Sold'],
];

function ComparisonStats({ libraries }: { libraries: Library[] }) {
  return (
    <table className="compare-stats">
      <caption>Library totals by platform, format and status</caption>
      <thead>
        <tr>
          <th scope="col">Category</th>
          {libraries.map(library => <th scope="col" key={library.displayName}>{library.displayName}</th>)}
        </tr>
      </thead>
      <tbody>
        {metrics.map(([label, match]) => {
          const values = libraries.map(({ games }) => games.filter(match).length);
          const high = Math.max(...values);
          return (
            <tr key={label}>
              <th scope="row">{label}</th>
              {values.map((value, index) => (
                <td key={index}>
                  {value === high ? <strong>{value}</strong> : value}
                  <span aria-hidden="true" style={{ width: `${high ? (value / high) * 100 : 0}%` }} />
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
