import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { usePreferences } from '../hooks/usePreferences';
import { useSEO } from '../hooks/useSEO';
import type { BulkGameResult } from '../services/thegamesdb';
import { CatalogPlatform, CatalogResults, GameCatalog, GameShelf } from './Search';
import './ReleaseCalendar.css';

const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function MonthShelves({ games }: { games: BulkGameResult[] }) {
  const months = new Map<string, BulkGameResult[]>();
  const ordered = [...games].sort((a, b) => (a.releaseDate || 'TBA').localeCompare(b.releaseDate || 'TBA'));
  for (const game of ordered) {
    const date = game.releaseDate?.slice(0, 10);
    const month = date && !Number.isNaN(Date.parse(date)) ? monthName.format(Date.parse(date)) : 'Date to be announced';
    if (!months.has(month)) months.set(month, []);
    months.get(month)!.push(game);
  }

  return (
    <div className="release-months">
      {Array.from(months, ([month, releases]) => (
        <details className="release-month" key={month} open>
          <summary>
            <h2>
              {month}
              <span>{releases.length} {releases.length === 1 ? 'game' : 'games'}</span>
              <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" />
            </h2>
          </summary>
          <GameShelf games={releases} />
        </details>
      ))}
    </div>
  );
}

export function ReleaseCalendar() {
  const { preferences, updatePreferences } = usePreferences();
  const { daysAhead = 90, platform = 'all' } = preferences.calendar ?? {};

  useSEO({
    title: 'Upcoming Nintendo Switch Games - Release Calendar - My Switch Library',
    description: 'Browse upcoming Nintendo Switch and Switch 2 game releases. See what’s coming soon and add games to your wishlist.',
    url: 'https://myswitchlibrary.com/calendar',
  });

  return (
    <GameCatalog upcoming>
      <div className="release-filters">
        <label className="catalog-field" htmlFor="release-timeframe">
          Timeframe
          <select id="release-timeframe" value={daysAhead}
            onChange={event => updatePreferences({ calendar: { daysAhead: Number(event.target.value), platform } })}>
            <option value={30}>Next 30 days</option>
            <option value={60}>Next 60 days</option>
            <option value={90}>Next 90 days</option>
            <option value={180}>Next 6 months</option>
            <option value={365}>Next year</option>
          </select>
        </label>
        <CatalogPlatform value={platform} onChange={platform => updatePreferences({ calendar: { daysAhead, platform } })} />
      </div>
      <CatalogResults key={`${platform}-${daysAhead}`} platform={platform} daysAhead={daysAhead}>
        {games => <MonthShelves games={games} />}
      </CatalogResults>
    </GameCatalog>
  );
}
